// 함께하장 2.0 서비스워커: 앱 설치를 가능하게 하고, 접속이 끊겼을 때 마지막으로 받은 화면을 보여 줍니다.
// 모임은 실시간이라 항상 서버의 최신 파일을 먼저 받고(network-first), 실패할 때만 저장본을 씁니다.
// /api/* 요청과 다른 사이트 요청(PeerJS, 글꼴 등)은 건드리지 않습니다.
// GitHub Pages 하위 경로(/hamkke-2/)에서도 동작하도록 모든 경로를 상대 경로로 다룹니다.
const VERSION = 'hamkke2-v2';
const SCOPE = new URL('./', self.registration.scope);
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/app/icon-192.png', './icons/app/icon-512.png'];

self.addEventListener('install', event => {
  event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || /\/api\//.test(url.pathname)) return;
  // 큰 파일(성경 전체, 음원, 3D 모델)은 매번 저장하지 않고 브라우저 기본 캐시에 맡깁니다.
  const skipStore = /(bible\.html|\.(m4a|mp3|mp4|webm|wasm|tflite|glb))$/.test(url.pathname);
  event.respondWith((async () => {
    try {
      const response = await fetch(request);
      if (response.ok && !skipStore) {
        const copy = response.clone();
        caches.open(VERSION).then(cache => cache.put(request, copy)).catch(() => {});
      }
      return response;
    } catch (error) {
      const cached = await caches.match(request, { ignoreSearch: request.mode === 'navigate' });
      if (cached) return cached;
      if (request.mode === 'navigate') {
        const shell = await caches.match(new URL('./index.html', SCOPE).href);
        if (shell) return shell;
      }
      throw error;
    }
  })());
});
