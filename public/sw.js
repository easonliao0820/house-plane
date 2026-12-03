// 離線支援（簡單版）：只處理這個網站自己的畫面檔案，不碰任何資料、不連外部伺服器。
// - 頁面：有網路時一律拿最新版（順便存一份），沒網路時用上次存的
// - /_next/static/ 的檔案：檔名含版本雜湊、內容不會變，存過就直接用
// - 其他（圖示、字型、manifest）：先用存的，背景再更新
// 改這個檔案的邏輯時，請把 VERSION 加 1，舊的快取會被清掉。
const VERSION = 4;
const CACHE = `first-home-v${VERSION}`;
const PAGES = ['/', '/records', '/list', '/more', '/more/settings', '/more/houses', '/more/mortgage', '/more/schedule', '/more/backup', '/more/help', '/more/stocks'];

// 從頁面 HTML 裡找出用到的 /_next/static/ 檔案，一起存起來
const assetsIn = (html) => [...new Set(html.match(/\/_next\/static\/[^"'\s)\\]+/g) ?? [])];

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await Promise.all(
        PAGES.map(async (url) => {
          try {
            const res = await fetch(url, { cache: 'no-cache' });
            if (!res.ok) return;
            const html = await res.clone().text();
            await cache.put(url, res);
            await Promise.all(assetsIn(html).map((a) => cache.add(a).catch(() => {})));
          } catch {
            // 某一頁失敗不影響安裝
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith('first-home-') && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  // 資料請求（例如 ETF 收盤價）一律直接上網抓，不存快取
  if (url.pathname.startsWith('/api/')) return;
  // 頁面切換時 Next.js 抓的資料（RSC）不存；沒網路時 Next.js 會改用整頁載入，再由下面的頁面快取接手
  if (req.headers.get('RSC') || url.searchParams.has('_rsc')) return;

  if (req.mode === 'navigate') {
    event.respondWith(networkFirstPage(req, url));
  } else if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(cacheFirst(req));
  } else {
    event.respondWith(staleWhileRevalidate(req, event));
  }
});

async function networkFirstPage(req, url) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) cache.put(url.pathname, res.clone());
    return res;
  } catch {
    return (await cache.match(url.pathname)) ?? (await cache.match('/')) ?? Response.error();
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req, event) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  const update = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(req, res.clone());
      return res;
    })
    .catch(() => hit ?? Response.error());
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  return update;
}
