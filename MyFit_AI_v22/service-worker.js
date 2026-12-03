// Offline cache for the app shell. Network-first, so updates show up right away.
const CACHE = "myfit-ai-v22";
const CDN_CACHE = "myfit-cdn-v1";
const CDN_HOSTS = ["cdn.jsdelivr.net", "storage.googleapis.com", "tfhub.dev", "www.kaggle.com"];
const FILES = [
  "./", "./index.html", "./privacy.html", "./styles.css", "./manifest.json", "./icon.svg", "./icon-192.png", "./icon-512.png", "./apple-touch-icon.png",
  "./libs/three.min.js", "./libs/GLTFLoader.js", "./models/miko.glb",
  "./js/i18n.js", "./js/i18n_extra.js", "./js/i18n_v4.js", "./js/i18n_v5.js", "./js/icons.js",
  "./js/foods.js", "./js/nutrients.js", "./js/food_art.js", "./js/features.js", "./js/plan.js",
  "./js/store.js", "./js/chat.js", "./js/pet.js", "./js/config.js", "./js/scanner.js", "./js/app.js", "./js/i18n_v9.js", "./js/i18n_v16.js", "./js/i18n_v19.js"
];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== CDN_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", e => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) {
    // Scanner libraries and model weights: keep the first download, so later scans start at once
    if (CDN_HOSTS.includes(url.hostname)) {
      e.respondWith(caches.open(CDN_CACHE).then(c => c.match(e.request).then(hit => hit || fetch(e.request).then(res => {
        if (res.ok) c.put(e.request, res.clone());
        return res;
      }))).catch(() => fetch(e.request)));
    }
    return;
  }
  e.respondWith(
    fetch(e.request)
      .then(res => {
        const copy = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html")))
  );
});
