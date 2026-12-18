export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const rawPath = url.pathname;
    const cfCountry = (request.cf && request.cf.country) || request.headers.get("cf-ipcountry") || "";
    const country = cfCountry.toUpperCase();
    const isYemenIP = country === "YE";

    const REGION_NAMES_AR = {
      YE: "اليمن",
      SA: "السعودية",
      AE: "الإمارات",
      KW: "الكويت",
      QA: "قطر",
      BH: "البحرين",
      OM: "عُمان",
      EG: "مصر",
      JO: "الأردن",
      IQ: "العراق",
      LB: "لبنان",
      SY: "سوريا",
      PS: "فلسطين",
      MA: "المغرب",
      DZ: "الجزائر",
      TN: "تونس",
      LY: "ليبيا",
      SD: "السودان",
      TR: "تركيا",
      US: "الولايات المتحدة",
      GB: "بريطانيا",
      DE: "ألمانيا",
      FR: "فرنسا",
      NL: "هولندا"
    };
    const visitorCountryAr = REGION_NAMES_AR[country] || (country && country !== "UNKNOWN" ? country : "");

    const cors = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
    };
    if (request.method === "OPTIONS") return new Response(null, { headers: cors });

    const kvStore = env.ALWALEED_KV;

    const getKV = async (key, fallback) => {
      if (!kvStore) return fallback;
      const val = await kvStore.get(key, "json");
      return val !== null ? val : fallback;
    };
    const setKV = async (key, data) => {
      if (kvStore) await kvStore.put(key, JSON.stringify(data));
    };

    const purgeConfigCache = async () => {
      const edgeCache = caches && caches.default ? caches.default : null;
      if (!edgeCache || !ctx || !ctx.waitUntil) return;
      for (const c of ["", "YE", "SA", "AE", "EG"]) {
        ctx.waitUntil(edgeCache.delete(new Request(`${url.origin}/api/config?country=${c}`, { method: "GET" })));
      }
    };

    const defaultSettings = {
      orgNameAr: "مؤسسة الوليد للإنسانية",
      orgNameEn: "Alwaleed Philanthropies",
      whatsapp: "966543373564",
      phone: "+966-11-211-0000",
      logoUrl: "/assets/media/setlogo-mxshlb3g.webp",
      faviconUrl: "/assets/media/setfavicon-mxshl6ja-oips.webp",
      heroImg: "/assets/media/setheroimg-mxshldol.webp",
      heroGallery: [
        "/assets/media/hero-1-mxshlm41.webp",
        "/assets/media/hero-2-mxshloxd.webp",
        "/assets/media/hero-3-mxshlr9q.webp"
      ],
      workImg1: "/assets/media/setworkimg1-mxshlg3n.webp",
      workImg2: "/assets/media/setworkimg2-mxshli2q.webp",
      workImg3: "/assets/media/setworkimg3-mxshlk0s.webp",
      keywordsAr: "مؤسسة الوليد للإنسانية, طلب مساعدة في السعودية, تقديم طلب مساعدة إلكتروني, طلب مساعدة مالية, مساعدات إنسانية السعودية, المساعدات الإنسانية, الدعم الاجتماعي, برامج المساعدة, متابعة طلب المساعدة, الاستعلام عن الطلب, تقديم طلب إلكتروني, المساعدات في المملكة العربية السعودية, مساعدة الأسر, الدعم المجتمعي, السعودية",
      keywordsEn: "Alwaleed Philanthropies, humanitarian aid Saudi Arabia, financial assistance request, social support programs, application tracking, charity initiatives",
      descriptionAr: "بوابة إلكترونية باللغة العربية لتقديم طلبات المساعدة والشكاوى والمساهمات والاستعلام عن الطلبات المسجلة، مع واجهة سهلة وسريعة لمستخدمي المملكة العربية السعودية.",
      descriptionEn: "Official electronic portal to submit assistance requests, complaints, and contributions, and track registered applications."
    };

    const normalizePost = (p, idx = 0) => {
      const slugRaw = (p.slug || p.id || `post-${idx + 1}`).toString().trim();
      const slug = slugRaw
        .toLowerCase()
        .replace(/\.html$/i, "")
        .replace(/[^a-z0-9_-]+/g, "-")
        .replace(/^-+|-+$/g, "") || `post-${idx + 1}`;
      const pathVal = p.path && String(p.path).startsWith("/") ? String(p.path) : `/${slug}.html`;
      const arObj = p.ar && typeof p.ar === "object" ? p.ar : {};
      const enObj = p.en && typeof p.en === "object" ? p.en : {};

      const titleAr = p.titleAr || arObj.title || p.titleEn || enObj.title || "";
      const titleEn = p.titleEn || enObj.title || p.titleAr || arObj.title || "";
      const descAr = p.descAr || arObj.metaDescription || arObj.summary || "";
      const descEn = p.descEn || enObj.metaDescription || enObj.summary || "";
      const contentAr = p.contentAr || arObj.summary || descAr || p.contentEn || enObj.summary || "";
      const contentEn = p.contentEn || enObj.summary || descEn || p.contentAr || arObj.summary || "";
      const keywordsAr = p.keywordsAr || (Array.isArray(p.categories) ? p.categories.join(", ") : "") || "";
      const keywordsEn = p.keywordsEn || "";

      return {
        id: String(p.id || `post-${idx + 1}`),
        slug,
        path: pathVal,
        linkMode: p.linkMode || "fixed",
        titleAr,
        titleEn,
        descAr,
        descEn,
        contentAr,
        contentEn,
        keywordsAr,
        keywordsEn,
        image: p.image || "",
        url: p.url || "",
        categories: Array.isArray(p.categories) ? p.categories : [],
        date: p.date || new Date().toISOString().slice(0, 10)
      };
    };

    const getAllPosts = async () => {
      const kvPosts = await getKV("posts", null);
      if (Array.isArray(kvPosts) && kvPosts.length > 0) {
        return kvPosts.map((p, i) => normalizePost(p, i));
      }
      if (env.ASSETS) {
        try {
          const assetReq = new Request(new URL("/posts.json", url.origin).toString(), request);
          const res = await env.ASSETS.fetch(assetReq);
          if (res.ok) {
            const jsonPosts = await res.json();
            const list = Array.isArray(jsonPosts) ? jsonPosts : (Array.isArray(jsonPosts?.posts) ? jsonPosts.posts : []);
            if (list.length > 0) return list.map((p, i) => normalizePost(p, i));
          }
        } catch (_) {}
      }
      return [];
    };

    const appendBroadcast = async (item) => {
      const list = await getKV("broadcasts", []);
      list.unshift({
        id: "notif_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        time: new Date().toISOString(),
        ...item
      });
      await setKV("broadcasts", list.slice(0, 50));
    };

    const escapeHtml = (str = "") =>
      String(str)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const renderPostHtml = (post, lang, baseUrl, settings) => {
      const isEn = lang === "en";
      const dir = isEn ? "ltr" : "rtl";
      const orgName = isEn ? (settings.orgNameEn || "Alwaleed Philanthropies") : (settings.orgNameAr || "مؤسسة الوليد للإنسانية");
      const title = isEn
        ? (post.titleEn || post.titleAr || "Article")
        : (post.titleAr || post.titleEn || "مقال");
      const desc = isEn
        ? (post.descEn || post.descAr || "")
        : (post.descAr || post.descEn || "");
      const kw = isEn
        ? (post.keywordsEn || post.keywordsAr || "")
        : (post.keywordsAr || post.keywordsEn || "");
      const bodyHtml = isEn
        ? (post.contentEn || post.descEn || post.contentAr || post.descAr || "")
        : (post.contentAr || post.descAr || post.contentEn || post.descEn || "");

      const slugEnc = encodeURIComponent(post.slug || post.id);
      const arUrl = `${baseUrl}/post.html?slug=${slugEnc}&lang=ar`;
      const enUrl = `${baseUrl}/post.html?slug=${slugEnc}&lang=en`;
      const imgTag = post.image
        ? `<img src="${escapeHtml(post.image)}" alt="${escapeHtml(title)}" class="w-full max-h-[420px] object-cover rounded-2xl mb-6 shadow" />`
        : "";
      const extLink = post.url
        ? `<div class="mt-8 pt-5 border-t"><a href="${escapeHtml(post.url)}" target="_blank" rel="noopener noreferrer" class="inline-block px-5 py-2.5 rounded-xl bg-[#0b8f5b] text-white font-bold text-sm">${isEn ? "Visit Portal Link →" : "الانتقال إلى الرابط المعتمد ←"}</a></div>`
        : "";

      const jsonLd = JSON.stringify({
        "@context": "https://schema.org",
        "@type": "Article",
        "headline": title,
        "description": desc,
        "image": post.image || settings.logoUrl || "",
        "datePublished": post.date || new Date().toISOString().slice(0, 10),
        "publisher": {
          "@type": "Organization",
          "name": orgName,
          "logo": { "@type": "ImageObject", "url": settings.logoUrl || "" }
        }
      });

      return `<!DOCTYPE html>
<html lang="${lang}" dir="${dir}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)} | ${escapeHtml(orgName)}</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <meta name="keywords" content="${escapeHtml(kw)}" />
  <meta name="robots" content="index, follow, max-image-preview:large" />
  <link rel="canonical" href="${isEn ? enUrl : arUrl}" />
  <link rel="alternate" hreflang="ar" href="${arUrl}" />
  <link rel="alternate" hreflang="en" href="${enUrl}" />
  <script type="application/ld+json">${jsonLd}</script>
  <link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <style>body{font-family:'Cairo',sans-serif;background:#f8fafc;color:#0f172a;}</style>
</head>
<body class="min-h-screen">
  <header class="bg-white border-b sticky top-0 z-10">
    <div class="max-w-4xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
      <a href="/?lang=${lang}" class="font-black text-[#0b8f5b] text-base sm:text-lg">${isEn ? "← Home" : "→ الرئيسية"}</a>
      <div class="flex items-center gap-2">
        <a href="${arUrl}" class="px-3 py-1 rounded-lg text-xs font-bold ${!isEn ? "bg-[#0b8f5b] text-white" : "bg-slate-100 text-slate-700"}">العربية</a>
        <a href="${enUrl}" class="px-3 py-1 rounded-lg text-xs font-bold ${isEn ? "bg-[#0b8f5b] text-white" : "bg-slate-100 text-slate-700"}">English</a>
      </div>
    </div>
  </header>
  <main class="max-w-4xl mx-auto px-4 py-8">
    <article class="bg-white rounded-3xl shadow-sm border p-6 sm:p-10">
      <div class="text-xs text-slate-400 mb-2">${escapeHtml(post.date || "")} • ${escapeHtml(orgName)}</div>
      <h1 class="text-2xl sm:text-3xl font-black text-slate-900 mb-6 leading-snug">${escapeHtml(title)}</h1>
      ${imgTag}
      <div class="prose max-w-none leading-8 text-slate-700 space-y-4 whitespace-pre-line">${escapeHtml(bodyHtml)}</div>
      ${extLink}
    </article>
  </main>
</body>
</html>`;
    };

    const isAlreadyMirrored = (src, cdnPrefix, ghRepo) => {
      if (!src) return true;
      if (src.startsWith("/assets/")) return true;
      if (cdnPrefix && src.startsWith(cdnPrefix + "/")) return true;
      if (ghRepo && src.includes(`cdn.jsdelivr.net/gh/${ghRepo}`)) return true;
      return false;
    };

    const mirrorImageToRepo = async (imgUrl, slugHint = "media") => {
      const src = (imgUrl || "").trim();
      if (!src || !/^https?:\/\//i.test(src)) return src;
      const ghToken = env.GITHUB_TOKEN || "";
      const ghRepo = env.GITHUB_REPO || "";
      const ghBranch = env.GITHUB_BRANCH || "main";
      const ghFolder = (env.GITHUB_MEDIA_DIR || "assets/media").replace(/^\/+|\/+$/g, "");
      const cdnPrefix = (env.MEDIA_CDN_PREFIX || "").replace(/\/+$/, "");

      if (!ghToken || !ghRepo) return src;
      if (isAlreadyMirrored(src, cdnPrefix, ghRepo)) return src;

      try {
        const hashBuf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(src));
        const hashHex = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 14);
        const extMatch = src.match(/\.(webp|png|jpe?g|gif|avif|svg)(?:\?|$)/i);
        const ext = extMatch ? extMatch[1].toLowerCase().replace("jpeg", "jpg") : "webp";
        const safeSlug = String(slugHint || "img").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").slice(0, 32) || "img";
        const filePath = `${ghFolder}/${safeSlug}-${hashHex}.${ext}`;
        const rawUrl = cdnPrefix ? `${cdnPrefix}/${filePath}` : `https://cdn.jsdelivr.net/gh/${ghRepo}@${ghBranch}/${filePath}`;

        const apiUrl = `https://api.github.com/repos/${ghRepo}/contents/${filePath}`;
        const ghHeaders = {
          "Authorization": `Bearer ${ghToken}`,
          "User-Agent": "Alwaleed-Worker-Mirror",
          "Accept": "application/vnd.github+json"
        };
        const existsRes = await fetch(`${apiUrl}?ref=${encodeURIComponent(ghBranch)}`, { headers: ghHeaders });
        if (existsRes.ok) return rawUrl;

        const imgRes = await fetch(src, { cf: { cacheTtl: 86400, cacheEverything: true } });
        if (!imgRes.ok) return src;
        const arrBuf = await imgRes.arrayBuffer();
        if (!arrBuf.byteLength || arrBuf.byteLength > 8 * 1024 * 1024) return src;

        const bytes = new Uint8Array(arrBuf);
        let binary = "";
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        const b64 = btoa(binary);

        const putRes = await fetch(apiUrl, {
          method: "PUT",
          headers: { ...ghHeaders, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: `mirror: ${filePath}`,
            content: b64,
            branch: ghBranch
          })
        });
        return putRes.ok ? rawUrl : src;
      } catch (_) {
        return src;
      }
    };

    const ADMIN_PASS = env.ADMIN_PASS || "Admin@2026";
    const isAuth = () => request.headers.get("Authorization") === `Bearer ${ADMIN_PASS}`;
    const adminHeaders = { ...cors, "Cache-Control": "no-store" };

    if (rawPath === "/robots.txt") {
      const base = `https://${url.host}`;
      const txt = `User-agent: *\nAllow: /\nDisallow: /admin.html\nDisallow: /api/\nSitemap: ${base}/sitemap.xml\n`;
      return new Response(txt, {
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" }
      });
    }

    if (rawPath === "/sitemap.xml") {
      const posts = await getAllPosts();
      const base = `https://${url.host}`;
      let xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n`;
      xml += `  <url><loc>${base}/?lang=ar</loc><changefreq>hourly</changefreq><priority>1.0</priority></url>\n`;
      xml += `  <url><loc>${base}/?lang=en</loc><changefreq>hourly</changefreq><priority>0.9</priority></url>\n`;
      for (const p of posts) {
        const slug = encodeURIComponent(p.slug || p.id);
        xml += `  <url><loc>${base}/post.html?slug=${slug}&amp;lang=ar</loc><changefreq>daily</changefreq><priority>0.85</priority></url>\n`;
        xml += `  <url><loc>${base}/post.html?slug=${slug}&amp;lang=en</loc><changefreq>daily</changefreq><priority>0.8</priority></url>\n`;
      }
      xml += `</urlset>`;
      return new Response(xml, {
        headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" }
      });
    }

    if (rawPath === "/api/config") {
      const cacheKey = new Request(`${url.origin}/api/config?country=${encodeURIComponent(country)}`, { method: "GET" });
      const edgeCache = caches && caches.default ? caches.default : null;
      if (edgeCache) {
        const cachedResp = await edgeCache.match(cacheKey);
        if (cachedResp) return cachedResp;
      }
      const kvSettings = await getKV("settings", {});
      const settings = { ...defaultSettings, ...(kvSettings && typeof kvSettings === "object" ? kvSettings : {}) };
      if (!Array.isArray(settings.heroGallery) || !settings.heroGallery.length) {
        settings.heroGallery = [settings.heroImg || defaultSettings.heroImg].filter(Boolean);
      }
      const posts = await getAllPosts();
      const broadcasts = await getKV("broadcasts", []);
      const updatedAt =
        (settings && settings.updatedAt) ||
        (posts[0] && posts[0].date) ||
        Date.now();

      const resp = Response.json(
        { isYemen: isYemenIP, country, visitorCountryAr, settings, posts, broadcasts, updatedAt },
        {
          headers: {
            ...cors,
            "Cache-Control": "public, max-age=15, s-maxage=30, stale-while-revalidate=60"
          }
        }
      );
      if (edgeCache && ctx && ctx.waitUntil) ctx.waitUntil(edgeCache.put(cacheKey, resp.clone()));
      return resp;
    }

    if (rawPath === "/api/post") {
      const slug = (url.searchParams.get("slug") || "").trim();
      const posts = await getAllPosts();
      const post = posts.find(p => p.slug === slug || p.id === slug || p.path === slug || `/${p.slug}.html` === slug) || null;
      return Response.json({ post, isYemen: isYemenIP, visitorCountryAr }, { headers: cors });
    }

    if (rawPath === "/api/apply" && request.method === "POST") {
      const body = await request.json();
      const apps = await getKV("applications", []);
      const existing = apps.find(a => a.nationalId === body.nationalId);
      if (existing) return Response.json({ duplicate: true, item: existing, isYemen: isYemenIP }, { headers: cors });
      const reqId = "REQ-" + Date.now().toString().slice(-6);
      const newApp = {
        id: reqId,
        ...body,
        status: "قيد الانتظار",
        approvedAmount: "0",
        feesAmount: "0",
        createdAt: new Date().toISOString()
      };
      apps.unshift(newApp);
      await setKV("applications", apps);

      const chats = await getKV("chats", {});
      if (!Array.isArray(chats[reqId])) chats[reqId] = [];
      chats[reqId].push({
        id: "sys_" + Date.now(),
        sender: "admin",
        text: `أهلاً بك ${body.fullName || ""}، تم استلام طلبك رقم (${reqId}) بنجاح. يمكنك متابعة حالته والتواصل معنا هنا.`,
        time: new Date().toISOString()
      });
      await setKV("chats", chats);

      return Response.json({ success: true, item: newApp, isYemen: isYemenIP }, { headers: cors });
    }

    if (rawPath === "/api/track" && request.method === "GET") {
      const q = (url.searchParams.get("q") || "").trim();
      const apps = await getKV("applications", []);
      const found = apps.filter(a => a.id === q || a.nationalId === q);
      return Response.json({ items: found, isYemen: isYemenIP }, { headers: cors });
    }

    if (rawPath === "/api/chat" && request.method === "GET") {
      const sid = url.searchParams.get("sid");
      const chats = await getKV("chats", {});
      const meta = await getKV("chat_meta", {});
      const list = Array.isArray(chats[sid]) ? chats[sid] : [];
      const savedCountry = meta[sid]?.countryAr || list.find(m => m.countryAr)?.countryAr || visitorCountryAr || "";
      return Response.json({
        messages: list,
        visitorCountryAr: savedCountry,
        updatedAt: list.length ? list[list.length - 1].time : null
      }, { headers: { ...cors, "Cache-Control": "no-cache" } });
    }

    if (rawPath === "/api/chat" && request.method === "POST") {
      const { sid, senderName, text, mediaType, mediaData, mediaName, duration, countryAr } = await request.json();
      if (!sid || (!text && !mediaData)) return Response.json({ error: "missing" }, { status: 400, headers: cors });
      const chats = await getKV("chats", {});
      if (!Array.isArray(chats[sid])) chats[sid] = [];
      const meta = await getKV("chat_meta", {});
      const resolvedCountry = countryAr || visitorCountryAr || meta[sid]?.countryAr || "";
      chats[sid].push({
        id: "msg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
        sender: "user",
        senderName: senderName || "",
        countryAr: resolvedCountry,
        text: text || "",
        mediaType: mediaType || "",
        mediaData: mediaData || "",
        mediaName: mediaName || "",
        duration: duration || "",
        time: new Date().toISOString()
      });
      await setKV("chats", chats);

      if (resolvedCountry || country) {
        meta[sid] = {
          countryAr: resolvedCountry || meta[sid]?.countryAr || "",
          countryCode: country || meta[sid]?.countryCode || ""
        };
        await setKV("chat_meta", meta);
      }

      return Response.json({ success: true, messages: chats[sid], visitorCountryAr: resolvedCountry }, { headers: cors });
    }
if (rawPath === "/api/push/public-key" && request.method === "GET") {
      return Response.json({ publicKey: env.VAPID_PUBLIC_KEY || "" }, { headers: cors });
    }

    if (rawPath === "/api/push/subscribe" && request.method === "POST") {
      const { sid, subscription } = await request.json().catch(() => ({}));
      if (!subscription || !subscription.endpoint) {
        return Response.json({ error: "invalid_subscription" }, { status: 400, headers: cors });
      }
      const subsMap = await getKV("push_subs", {});
      const key = `${sid || "anon"}:${subscription.endpoint.slice(-24)}`;
      subsMap[key] = { sid: sid || "", subscription, updatedAt: new Date().toISOString() };
      await setKV("push_subs", subsMap);
      return Response.json({ success: true }, { headers: cors });
    }
    if (rawPath.startsWith("/api/admin/")) {
      if (!isAuth()) return Response.json({ error: "Unauthorized" }, { status: 401, headers: adminHeaders });

      if (rawPath === "/api/admin/chat" && request.method === "POST") {
        const { sid, text, mediaType, mediaData, mediaName, duration } = await request.json();
        if (!sid || (!text && !mediaData)) return Response.json({ error: "missing" }, { status: 400, headers: adminHeaders });
        const chats = await getKV("chats", {});
        if (!Array.isArray(chats[sid])) chats[sid] = [];
        chats[sid].push({
          id: "msg_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
          sender: "admin",
          text: text || "",
          mediaType: mediaType || "",
          mediaData: mediaData || "",
          mediaName: mediaName || "",
          duration: duration || "",
          time: new Date().toISOString()
        });
        await setKV("chats", chats);
        if (ctx && ctx.waitUntil) {
          ctx.waitUntil(sendWebPushToTargets({
            targetSid: sid,
            payload: { title: defaultSettings.orgNameAr, body: text || "لديك رسالة جديدة", url: `/chat.html?sid=${encodeURIComponent(sid)}`, tag: `chat-${sid}` }
          }));
        }
        return Response.json({ success: true, messages: chats[sid] }, { headers: adminHeaders });
      }

      if (rawPath === "/api/admin/broadcast" && request.method === "POST") {
        const { title, body, targetSid, url: targetUrl } = await request.json();
        if (!title && !body) return Response.json({ error: "missing" }, { status: 400, headers: adminHeaders });
        const kvSettings = await getKV("settings", {});
        const orgName = kvSettings?.orgNameAr || defaultSettings.orgNameAr;
        const notifItem = {
          title: title || orgName,
          body: body || "",
          targetSid: targetSid || "",
          url: targetUrl || (targetSid ? `/chat.html?sid=${encodeURIComponent(targetSid)}` : "/")
        };
        await appendBroadcast(notifItem);
        if (ctx && ctx.waitUntil) {
          ctx.waitUntil(sendWebPushToTargets({
            targetSid: targetSid || "",
            payload: { title: notifItem.title, body: notifItem.body, url: notifItem.url, tag: "broadcast" }
          }));
        }

        if (targetSid) {
          const chats = await getKV("chats", {});
          if (!Array.isArray(chats[targetSid])) chats[targetSid] = [];
          chats[targetSid].push({
            id: "bcast_" + Date.now(),
            sender: "admin",
            text: `📢 ${notifItem.title}\n${notifItem.body}`.trim(),
            time: new Date().toISOString()
          });
          await setKV("chats", chats);
        }
        return Response.json({ success: true, item: notifItem }, { headers: adminHeaders });
      }

      if (rawPath === "/api/admin/data" && request.method === "GET") {
        return Response.json({
          applications: await getKV("applications", []),
          posts: await getAllPosts(),
          chats: await getKV("chats", {}),
          chatMeta: await getKV("chat_meta", {}),
          settings: await getKV("settings", {}),
          broadcasts: await getKV("broadcasts", [])
        }, { headers: adminHeaders });
      }

      if (rawPath === "/api/admin/settings" && request.method === "POST") {
        const body = await request.json();
        const mirrorEnabled = body.mirrorToRepo !== false;
        if (mirrorEnabled && (env.GITHUB_TOKEN && env.GITHUB_REPO)) {
          if (body.logoUrl) body.logoUrl = await mirrorImageToRepo(body.logoUrl, "logo");
          if (body.faviconUrl) body.faviconUrl = await mirrorImageToRepo(body.faviconUrl, "favicon");
          if (body.heroImg) body.heroImg = await mirrorImageToRepo(body.heroImg, "hero");
          if (body.workImg1) body.workImg1 = await mirrorImageToRepo(body.workImg1, "work1");
          if (body.workImg2) body.workImg2 = await mirrorImageToRepo(body.workImg2, "work2");
          if (body.workImg3) body.workImg3 = await mirrorImageToRepo(body.workImg3, "work3");
          if (Array.isArray(body.heroGallery)) {
            body.heroGallery = await Promise.all(body.heroGallery.map((u, i) => mirrorImageToRepo(u, `hero-${i + 1}`)));
          }
        }
        delete body.mirrorToRepo;
        body.updatedAt = Date.now();
        await setKV("settings", body);
        await purgeConfigCache();
        return Response.json({ success: true, settings: body }, { headers: adminHeaders });
      }

      if (rawPath === "/api/admin/application" && request.method === "POST") {
        const { id, status, approvedAmount, feesAmount, adminNote } = await request.json();
        const apps = await getKV("applications", []);
        const idx = apps.findIndex(a => a.id === id);
        let updatedItem = null;
        if (idx !== -1) {
          apps[idx].status = status;
          apps[idx].approvedAmount = approvedAmount;
          apps[idx].feesAmount = feesAmount;
          if (typeof adminNote === "string") apps[idx].adminNote = adminNote;
          apps[idx].updatedAt = new Date().toISOString();
          updatedItem = apps[idx];
          await setKV("applications", apps);

          const decisionText = status === "مقبول" ? "تم القبول" : (status === "مرفوض" ? "تم الرفض" : status);
          await appendBroadcast({
            title: `تحديث حالة الطلب ${id}`,
            body: `${decisionText} • المبلغ المعتمد: ${approvedAmount ?? 0} • الرسوم: ${feesAmount ?? 0}`,
            targetSid: id,
            url: `/chat.html?sid=${encodeURIComponent(id)}`
          });

          const chats = await getKV("chats", {});
          if (!Array.isArray(chats[id])) chats[id] = [];
          chats[id].push({
            id: "st_" + Date.now(),
            sender: "admin",
            text: `📌 تحديث حالة الطلب (${id}): ${decisionText}\nالمبلغ المعتمد: ${approvedAmount ?? 0}\nالرسوم: ${feesAmount ?? 0}${adminNote ? `\nملاحظة: ${adminNote}` : ""}`,
            time: new Date().toISOString()
          });
          await setKV("chats", chats);
        }
        if (ctx && ctx.waitUntil) {
            ctx.waitUntil(sendWebPushToTargets({
              targetSid: id,
              payload: { title: `تحديث حالة الطلب ${id}`, body: `${decisionText} • المبلغ: ${approvedAmount ?? 0}`, url: `/chat.html?sid=${encodeURIComponent(id)}`, tag: `app-${id}` }
            }));
          }
        return Response.json({ success: true, item: updatedItem }, { headers: adminHeaders });
      }

      if (rawPath === "/api/admin/posts" && request.method === "POST") {
        const body = await request.json();
        const posts = await getAllPosts();
        const randomSlug = "p-" + Math.random().toString(36).slice(2, 9);
        const rawSlugInput = (body.slug || "").trim();
        const cleanSlug = rawSlugInput
          .toLowerCase()
          .replace(/\.html$/i, "")
          .replace(/[^a-z0-9/_-]+/g, "-")
          .replace(/^\/+|\/+$/g, "")
          .replace(/\//g, "-");
        const slug = body.linkMode === "random" ? randomSlug : (cleanSlug || randomSlug);
        const customPath = rawSlugInput.startsWith("/") ? rawSlugInput : `/${slug}.html`;

        const newPost = normalizePost({
          id: Date.now().toString(),
          slug,
          path: customPath,
          linkMode: body.linkMode || "fixed",
          titleAr: body.titleAr || "",
          titleEn: body.titleEn || "",
          descAr: body.descAr || "",
          descEn: body.descEn || "",
          contentAr: body.contentAr || body.descAr || "",
          contentEn: body.contentEn || body.descEn || "",
          keywordsAr: body.keywordsAr || "",
          keywordsEn: body.keywordsEn || "",
          image: (env.GITHUB_TOKEN && env.GITHUB_REPO && body.image) ? await mirrorImageToRepo(body.image, slug) : (body.image || ""),
          date: new Date().toLocaleDateString("en-CA")
        });
        posts.unshift(newPost);
        await setKV("posts", posts);
        await purgeConfigCache();
        await appendBroadcast({
          title: newPost.titleAr || newPost.titleEn || "منشور جديد",
          body: newPost.descAr || newPost.descEn || "تم نشر محتوى جديد على البوابة.",
          targetSid: "",
          url: `/post.html?slug=${encodeURIComponent(newPost.slug)}&lang=ar`
        });

        return Response.json({ success: true, post: newPost }, { headers: adminHeaders });
      }

      if (rawPath === "/api/admin/posts/import" && request.method === "POST") {
        const body = await request.json();
        const incoming = Array.isArray(body.posts) ? body.posts : [];
        const mode = body.mode === "replace" ? "replace" : "merge";
        const mirrorOnImport = body.mirrorImages === true;
        const current = mode === "replace" ? [] : await getAllPosts();
        const mapByKey = new Map();

        for (const p of current) {
          const norm = normalizePost(p);
          mapByKey.set(norm.path || norm.slug || norm.id, norm);
        }

        const cdnPrefix = (env.MEDIA_CDN_PREFIX || "").replace(/\/+$/, "");
        for (let idx = 0; idx < incoming.length; idx++) {
          const normalized = normalizePost(incoming[idx], idx);
          if (
            mirrorOnImport &&
            env.GITHUB_TOKEN &&
            env.GITHUB_REPO &&
            normalized.image &&
            !isAlreadyMirrored(normalized.image, cdnPrefix, env.GITHUB_REPO)
          ) {
            normalized.image = await mirrorImageToRepo(normalized.image, normalized.slug || `post-${idx}`);
          }
          mapByKey.set(normalized.path, normalized);
        }

        const merged = Array.from(mapByKey.values());
        await setKV("posts", merged);
        await purgeConfigCache();
        return Response.json({ success: true, count: merged.length, importedCount: incoming.length }, { headers: adminHeaders });
      }

      if (rawPath === "/api/admin/posts/delete" && request.method === "POST") {
        const { id } = await request.json();
        const posts = (await getAllPosts()).filter(p => p.id !== id);
        await setKV("posts", posts);
        await purgeConfigCache();
        return Response.json({ success: true }, { headers: adminHeaders });
      }
    }

    let langFromPath = url.searchParams.get("lang") === "en" ? "en" : "ar";
    let lookupPath = rawPath;
    if (rawPath.startsWith("/en/")) {
      langFromPath = "en";
      lookupPath = rawPath.slice(3) || "/";
    } else if (rawPath.startsWith("/ar/")) {
      langFromPath = "ar";
      lookupPath = rawPath.slice(3) || "/";
    }

    const isStaticAssetPath =
      rawPath === "/" ||
      rawPath === "/index.html" ||
      rawPath === "/admin.html" ||
      rawPath === "/chat.html" ||
      rawPath === "/post.html" ||
      rawPath === "/posts.json" ||
      rawPath.startsWith("/assets/");

    if (!isStaticAssetPath) {
      const posts = await getAllPosts();
      const matchedPost = posts.find(p =>
        p.path === lookupPath ||
        p.path === rawPath ||
        `/${p.slug}.html` === lookupPath
      );

      if (matchedPost) {
        const kvSettings = await getKV("settings", {});
        const settings = { ...defaultSettings, ...(kvSettings && typeof kvSettings === "object" ? kvSettings : {}) };
        return new Response(renderPostHtml(matchedPost, langFromPath, `https://${url.host}`, settings), {
          headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=3600" }
        });
      }
    }

    let assetRes = await env.ASSETS.fetch(request);
    if (rawPath === "/" || rawPath === "/index.html") {
      const lang = url.searchParams.get("lang") === "en" ? "en" : "ar";
      const settings = await getKV("settings", null);
      if (settings && env.HTMLRewriter) {
        const kw = lang === "en" ? (settings.keywordsEn || settings.keywordsAr) : (settings.keywordsAr || settings.keywordsEn);
        const desc = lang === "en" ? (settings.descriptionEn || settings.descriptionAr) : (settings.descriptionAr || settings.descriptionEn);
        assetRes = new HTMLRewriter()
          .on("html", { element(e) { e.setAttribute("lang", lang); e.setAttribute("dir", lang === "en" ? "ltr" : "rtl"); } })
          .on('meta[name="keywords"]', { element(e) { if (kw) e.setAttribute("content", kw); } })
          .on('meta[name="description"]', { element(e) { if (desc) e.setAttribute("content", desc); } })
          .transform(assetRes);
        return assetRes;
      }
    }

    if (assetRes && /\.(png|jpe?g|webp|gif|avif|svg|ico|woff2?|css|js)$/i.test(rawPath)) {
      const h = new Headers(assetRes.headers);
      h.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
      return new Response(assetRes.body, { status: assetRes.status, statusText: assetRes.statusText, headers: h });
    }
    return assetRes;
  }
};
