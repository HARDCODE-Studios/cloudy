const CACHE_NAME = "cloudify-v18";
const ASSETS = [
    "./offline.html",
    "./assets/css/app.css",
    "./assets/js/app.js",
    "./assets/img/icon-192.png",
    "./assets/img/icon-512.png",
    "./assets/img/icon-maskable-512.png",
    "./assets/img/apple-touch-icon.png",
    "./assets/img/favicon-32.png",
    "./assets/img/favicon-16.png",
    "./assets/img/cloudify-social.png",
    "./assets/data/cloud-reference-manifest.json",
    "./assets/img/reference/altocumulus-1.webp",
    "./assets/img/reference/altocumulus-2.webp",
    "./assets/img/reference/altostratus-1.webp",
    "./assets/img/reference/altostratus-2.webp",
    "./assets/img/reference/cirrocumulus-1.webp",
    "./assets/img/reference/cirrocumulus-2.webp",
    "./assets/img/reference/cirrostratus-1.webp",
    "./assets/img/reference/cirrostratus-2.webp",
    "./assets/img/reference/cirrus-1.webp",
    "./assets/img/reference/cirrus-2.webp",
    "./assets/img/reference/cumulonimbus-1.webp",
    "./assets/img/reference/cumulonimbus-2.webp",
    "./assets/img/reference/cumulus-1.webp",
    "./assets/img/reference/cumulus-2.webp",
    "./assets/img/reference/nimbostratus-1.webp",
    "./assets/img/reference/nimbostratus-2.webp",
    "./assets/img/reference/stratocumulus-1.webp",
    "./assets/img/reference/stratocumulus-2.webp",
    "./assets/img/reference/stratus-1.webp",
    "./assets/img/reference/stratus-2.webp",
    "./manifest.webmanifest"
];

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))
        )
    );
    self.clients.claim();
});

self.addEventListener("fetch", (event) => {
    if (event.request.method !== "GET") {
        return;
    }

    const requestUrl = new URL(event.request.url);
    const isSameOrigin = requestUrl.origin === self.location.origin;

    if (!isSameOrigin) {
        return;
    }

    const isApiRequest = requestUrl.pathname.includes("/api/");
    const isNavigationRequest = event.request.mode === "navigate";
    // index.php adds ?v= per request; caching those URLs would grow the cache forever and
    // ignore precache entries for bare paths. Always hit the network for bundled CSS/JS.
    const isBundledAsset = requestUrl.pathname.includes("/assets/");

    if (isApiRequest) {
        return;
    }

    if (isNavigationRequest) {
        event.respondWith(
            fetch(event.request).catch(() => caches.match("./offline.html"))
        );
        return;
    }

    if (isBundledAsset) {
        event.respondWith(
            caches.match(event.request).then((cached) => {
                const networkFetch = fetch(event.request).then((response) => {
                    if (!response.ok) {
                        return response;
                    }

                    const copy = response.clone();
                    event.waitUntil(
                        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy))
                    );
                    return response;
                });

                if (cached) {
                    event.waitUntil(networkFetch.catch(() => undefined));
                    return cached;
                }

                return networkFetch;
            })
        );
        return;
    }

    event.respondWith(
        caches.match(event.request).then((cached) => {
            if (cached) {
                return cached;
            }

            return fetch(event.request)
                .then((response) => {
                    const cloned = response.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(event.request, cloned));
                    return response;
                })
                .catch(() => caches.match("./offline.html"));
        })
    );
});
