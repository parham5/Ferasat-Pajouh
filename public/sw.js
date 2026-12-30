// Cache anonymous fallback documents only. Never intercept API calls or RSC requests.
const CACHE = "ferasat-pajouh-v3";
const fallback = ["/offline", "/en/offline"];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache =>
    cache.addAll(fallback.map(path => new Request(path, { credentials: "omit", cache: "reload" })))
  ));
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith("ferasat-pajouh-") && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("message", event => {
  if (event.data?.type === "SKIP_WAITING") event.waitUntil(self.skipWaiting());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  event.respondWith(fetch(request).catch(async () => {
    const cache = await caches.open(CACHE);
    const english = url.pathname === "/en" || url.pathname.startsWith("/en/");
    const stored = await cache.match(fallback[Number(english)]);
    if (!stored) return Response.error();
    // Offline navigations may have no route chunks or CSS in the HTTP cache.
    // Keep the server-rendered links. Prevent hydration from replacing them.
    const style = "<style>body{margin:0;background:#faf6ed;color:#232421;font:1rem/1.8 Tahoma,Arial,sans-serif}body>div:not(:has(main)),header,footer,nav,button,svg{display:none!important}main{max-width:38rem;margin:auto;padding:12vh 1.5rem;text-align:center}main a{display:inline-block;margin:.4rem;padding:.65rem 1rem;border:1px solid currentColor;border-radius:.65rem;color:#663713}main h1{line-height:1.45}</style>";
    const html = (await stored.text()).replace("</head>", style + "</head>");
    return new Response(html, { headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff"
    } });
  }));
});

self.addEventListener("push", event => {
  if (!event.data) return;
  const {title,body,path} = event.data.json();
  event.waitUntil(self.registration.showNotification(title,{body,tag:"fp-inbox",data:{path}}));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  const dest=event.notification.data?.path;
  const path=/^\/(en\/)?(admin|teacher|student)$/.test(dest)?dest:"/";
  event.waitUntil(self.clients.openWindow(path));
});
