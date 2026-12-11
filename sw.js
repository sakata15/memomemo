const CACHE_NAME = 'pastel-memo-auto-cache';
const ASSETS = [
  './',
  './index.html',
  './style.css',
  './script.js',
  './manifest.json'
];

// インストール時に初期ファイルをキャッシュし、待機せず即座に有効化
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

// 古いバージョンのキャッシュがあれば掃除し、開いているタブを即座に制御下に置く
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      );
    })
  );
  self.clients.claim();
});

// Network First（ネット優先・オフライン時はキャッシュ）
self.addEventListener('fetch', (event) => {
  // GETリクエスト以外はそのまま通信
  if (event.request.method !== 'GET') return;

  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        // 最新ファイルの取得に成功したら、キャッシュも最新に上書き保存する
        if (networkResponse && networkResponse.status === 200) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone);
          });
        }
        return networkResponse;
      })
      .catch(() => {
        // オフライン（通信失敗）のときだけキャッシュから返す
        return caches.match(event.request);
      })
  );
});