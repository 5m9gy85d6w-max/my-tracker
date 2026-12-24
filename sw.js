const CACHE_NAME = "miy-oblik-pwa-v3";
const APP_SHELL = [
  "./index.html",
  "./manifest.json",
  "./icon-180.png",
  "./icon-192.png",
  "./icon-512.png"
];

function cleanResponse(res) {
  if (!res.redirected) return Promise.resolve(res);
  return res.blob().then((body) => new Response(body, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers
  }));
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        APP_SHELL.map((url) =>
          fetch(url, { cache: "reload" }).then((res) => {
            if (res && res.ok) {
              return cleanResponse(res).then((clean) => cache.put(url, clean));
            }
            return Promise.reject(new Error("Failed to cache " + url));
          })
        )
      ))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((k) => k.startsWith("miy-oblik-") && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    let cacheWrite = null;
    const networkPromise = fetch(req)
      .then((res) => {
        if (res && res.ok && res.type === "basic" && !res.redirected) {
          const copy = res.clone();
          cacheWrite = caches.open(CACHE_NAME).then((cache) => cache.put("./index.html", copy));
        }
        return res;
      })
      .catch(() => null);

    event.waitUntil(networkPromise.then(() => cacheWrite || undefined));

    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match("./index.html", { ignoreSearch: true });
        if (cached) return cached;
        const net = await networkPromise;
        return net || new Response("Офлайн: відкрийте додаток один раз з інтернетом. / Offline: open the app once with internet.", {
          status: 503,
          headers: { "Content-Type": "text/plain; charset=utf-8" }
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.open(CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req, { ignoreSearch: true });
      if (cached) return cached;
      try {
        const res = await fetch(req);
        if (res && res.ok && res.type === "basic" && !res.redirected) {
          cache.put(req, res.clone());
        }
        return res;
      } catch (err) {
        return Response.error();
      }
    })
  );
});
