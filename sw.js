// 앱 화면, 번역·글자 인식 엔진, 트레킹 안내 웹앱(/guide/)을 휴대폰에 저장해 오프라인에서도 열리게 한다.
// (번역·음성 모델은 Transformers.js가 'transformers-cache'에 따로 저장한다)
const CACHE = 'hyeonpung-v17';
const RUNTIME = 'hyeonpung-runtime';   // 지도 타일·글꼴·날씨처럼 볼 때마다 저장하는 것
const SHELL = [
  './', 'index.html', 'app.js', 'models.js', 'home.js', 'transit.js', 'ktm.js', 'home-pano.json', 'phrases.js', 'engine-worker.js', 'manifest.webmanifest',
  'icons/icon-192.png', 'icons/icon-512.png', 'fonts/pretendard-sub.woff2', 'fonts/ndv-500.woff2', 'fonts/ndv-700.woff2',
  'lib/transformers.min.js', 'lib/ort-setup.js', 'lib/ort.wasm.min.mjs', 'lib/ort-wasm-simd-threaded.mjs', 'lib/ort-wasm-simd-threaded.wasm',
  'lib/ocr/tesseract.esm.min.js', 'lib/ocr/worker.min.js', 'lib/ocr/tesseract-core-simd-lstm.wasm.js', 'lib/ocr/tesseract-core-lstm.wasm.js',
  'lib/ocr/lang/nep.traineddata.gz', 'lib/ocr/lang/eng.traineddata.gz',
  // 트레킹 안내 웹앱
  'guide/', 'guide/index.html', 'guide/favicon.ico', 'guide/assets/index-8dPtTfaP.js', 'guide/assets/index-Dk9LQkpY.css', 'guide/offline-note.js', 'guide/back-to-app.js',
  'guide/assets/MapPage-DS5bpwPb.js', 'guide/assets/Admin-CfWb2faZ.js', 'guide/assets/pdf-BnPRJEQ6.js', 'guide/assets/ocr-CpbTKfTb.js', 'guide/assets/index-BZH6TDpT.js',
  'guide/geo/abc360.json', 'guide/geo/countries.json', 'guide/geo/pano.json', 'guide/geo/annapurna.jpg', 'guide/geo/nepal.jpg',
  'guide/geo/peak-annapurna.jpg', 'guide/geo/peak-dhaulagiri.jpg', 'guide/geo/peak-everest.jpg', 'guide/geo/peak-machapuchare.jpg', 'guide/geo/peak-manaslu.jpg',
];
const TILE_HOSTS = ['tile.openstreetmap.org', 'server.arcgisonline.com'];
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const MAX_TILES = 1500;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))) /* 브라우저 임시 저장본이 섞이지 않게 서버에서 새로 받는다 */).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(
    ks.filter((k) => (k.startsWith('namaste-') || k.startsWith('hyeonpung-v')) && k !== CACHE).map((k) => caches.delete(k)),
  )).then(() => self.clients.claim()));
});

async function cacheFirst(req, cacheName, limit) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') {
    const c = await caches.open(cacheName);
    await c.put(req, res.clone());
    if (limit) c.keys().then((ks) => { if (ks.length > limit) ks.slice(0, ks.length - limit).forEach((k) => c.delete(k)); });
  }
  return res;
}
async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(RUNTIME)).put(req, res.clone());
    return res;
  } catch {
    const hit = await caches.match(req);
    if (hit) return hit;
    throw new Error('offline');
  }
}

// 번역 엔진의 다중 스레드에 필요한 격리 헤더를 붙인다(헤더 설정이 없는 호스팅에서도 빠르게 돌도록).
// 트레킹 안내(/guide/)는 외부 지도·글꼴을 써야 하므로 제외한다.
function isolate(req, res) {
  if (!res || !res.ok || res.redirected || !['document', 'worker', 'sharedworker', 'script'].includes(req.destination)) return res;
  const h = new Headers(res.headers);
  h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Opener-Policy', 'same-origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    const inGuide = url.pathname.startsWith(new URL('guide/', self.registration.scope).pathname);
    e.respondWith(caches.match(req, { ignoreSearch: true }).then((hit) => hit || fetch(req).catch(() => {
      if (req.mode !== 'navigate') return Response.error();
      return caches.match(inGuide ? 'guide/index.html' : 'index.html');
    })).then((res) => (inGuide ? res : isolate(req, res))));
  } else if (TILE_HOSTS.includes(url.hostname)) {
    e.respondWith(cacheFirst(req, 'hyeonpung-tiles', MAX_TILES)); // 온라인에서 한 번 본 지도는 오프라인에서도 보임
  } else if (FONT_HOSTS.includes(url.hostname)) {
    e.respondWith(cacheFirst(req, RUNTIME));
  } else if (url.hostname === 'api.open-meteo.com') {
    e.respondWith(networkFirst(req)); // 오프라인이면 마지막으로 받은 날씨
  }
  // 그 밖의 외부 요청(모델 내려받기 등)은 건드리지 않음
});
