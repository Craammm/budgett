const CACHE_NAME = 'smartbudget-pro-v2';
const APP_ASSETS = [
  '/',
  '/static/style.css',
  '/static/app.js',
  '/static/manifest.json'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_ASSETS))
  );
});

self.addEventListener('fetch', (event) => {
  // 對於動態 Firebase 資料及 API 請求採取網絡通行原則，其餘採用快取優先
  if (event.request.url.includes('/api/') || event.request.url.includes('firebaseio.com')) {
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cachedResponse) => {
      return cachedResponse || fetch(event.request);
    })
  );
});