// 매쓰 서바이벌 서비스 워커: 앱 설치(홈 화면에 추가)와 오프라인 열기를 돕는다.
// 학습 기록(브라우저 저장소)은 건드리지 않는다.
const CACHE_VERSION = 'math-survival-v3.0.2-startup-3';
// 같은 주소(gmlduqzhd123-lab.github.io)의 다른 앱들과 저장소를 함께 쓰므로, 이 앱의 이전 캐시만 지운다.
const CACHE_PREFIX = 'math-survival-v';
const MEDIA_PREFIX = 'math-survival-media-';
const MEDIA_CACHE = MEDIA_PREFIX + 'assets-1';
const DEFERRED_AUDIO = './src/assets/music/math-survival-bgm.mp3';
const DEFERRED_ART = [
    './src/v3/assets/cat-walk.svg',
    './src/v3/assets/dragon-walk.svg',
    './src/v3/assets/enemy-archer.svg',
    './src/v3/assets/enemy-bat.svg',
    './src/v3/assets/enemy-frost.svg',
    './src/v3/assets/enemy-healer.svg',
    './src/v3/assets/enemy-jelly.svg',
    './src/v3/assets/enemy-ram.svg',
    './src/v3/assets/enemy-sentinel.svg',
    './src/v3/assets/enemy-shaman.svg',
    './src/v3/assets/enemy-sprout.svg',
    './src/v3/assets/enemy-turtle.svg',
    './src/v3/assets/fox-walk.svg',
    './src/v3/assets/otter-walk.svg',
    './src/v3/assets/owl-walk.svg',
    './src/v3/assets/panda-walk.svg',
    './src/v3/assets/rabbit-walk.svg',
    './src/v3/assets/cat.svg',
    './src/v3/assets/dragon.svg',
    './src/v3/assets/fox.svg',
    './src/v3/assets/otter.svg',
    './src/v3/assets/owl.svg',
    './src/v3/assets/panda.svg',
    './src/v3/assets/rabbit.svg',
    './src/assets/sprites/freeze-clock.png',
    './src/assets/sprites/healing-heart.png',
    './src/assets/sprites/invincibility-shield.png',
    './src/assets/sprites/knowledge-book.png',
    './src/assets/sprites/knowledge-staff.png',
    './src/assets/sprites/magic-quill.png',
    './src/assets/sprites/math-bomb.png',
    './src/assets/sprites/math-boomerang.png',
    './src/assets/sprites/math-magnet.png',
    './src/assets/sprites/pencil-sword.png',
    './src/assets/sprites/speed-boots.png',
    './src/assets/sprites/treasure-chest.png'
];
const APP_SHELL = [
    './src/audio-focus.js',
    './src/control-layout.js',
    './src/tutorial.js',
    './src/tutorial.css',
    './src/response-timer.js',
    './src/bgm.js',
    './src/v3/world.js',
    './src/v3/terrain.js',
    './src/cozy-ui.css',
    './src/home.css',
    './src/fonts/DoHyeon-Title.woff2',
    './src/assets/home/fox.svg',
    './src/assets/home/panda.svg',
    './src/fonts/PretendardVariable.woff2',
    './src/startup.js',
    './src/play-ui.js',
    './src/play-ui.css',
    './',
    './src/v3/dungeon.js',
    './src/v3/music.js',

    './src/combat-v2.js',
    './src/combat.js',
    './src/configuration.js',
    './src/core.js',
    './src/entities.js',
    './src/focused-review.js',
    './src/input.js',
    './src/items.js',
    './src/learning.js',
    './src/diagnostics.js',
    './src/main.js',
    './src/MAPS.js',
    './src/mastery.js',
    './src/math-engine.js',
    './src/math.js',
    './src/player.js',
    './src/question-visual.js',
    './src/render-budget.js',
    './src/speech.js',
    './src/sprites.js',
    './src/state.js',
    './src/storage.js',
    './src/savegame.js',
    './src/ui.js',
    './src/v2.js',
    './src/version.js',
    './src/v3/content-data.js',
    './src/v3/content.js',
    './src/v3/graphics.js',
    './src/v3/index.js',
    './src/v3/math-combat.js',
    './src/v3/modes.js',
    './src/v3/monsters.js',
    './src/v3/performance.js',
    './src/v3/progress-ui.js',
    './src/v3/progress.js',
    './src/v3/survival.js',
    './src/v3/teacher.js',
    './src/v3/weapons-data.js',
    './src/v3/weapons.js',
    './data/curriculum.json',

    './index.html',
    './manifest.webmanifest',
    './ys-install.js',
    './ys-qr.js',
    './qr.svg',
    './src/original.css',
    './src/v2.css',
    './src/layout.css',
    './src/typography.css',
    './src/tokens.css',
    './src/sprites.css',
    './src/v3/qr-gen.js',
    './src/fonts/Jua-Regular.woff2',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png',
    './icons/apple-touch-icon.png'
];

const assetURL = path => new URL(path, self.registration.scope).href;
const deferredArtURLs = DEFERRED_ART.map(assetURL);
const deferredURLs = new Set([...deferredArtURLs, assetURL(DEFERRED_AUDIO)]);
let warmingArt;

async function cacheMedia(cache, url) {
    const cached = await cache.match(url);
    if (cached) return cached;
    const response = await fetch(url, {cache: 'reload'});
    if (response.ok) await cache.put(url, response.clone()).catch(() => {});
    return response;
}

self.addEventListener('message', event => {
    if (event.data !== 'warm-game-art') return;
    warmingArt ??= (async () => {
        const cache = await caches.open(MEDIA_CACHE);
        for (let offset = 0; offset < deferredArtURLs.length; offset += 3) {
            await Promise.allSettled(deferredArtURLs.slice(offset, offset + 3).map(url => cacheMedia(cache, url)));
        }
    })().catch(() => {}).finally(() => { warmingArt = null; });
    event.waitUntil(warmingArt);
});

self.addEventListener('install', event => {
    event.waitUntil(caches.open(CACHE_VERSION)
        .then(cache => cache.addAll([...new Set(APP_SHELL)]))
        .then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(key => (key.startsWith(CACHE_PREFIX) && key !== CACHE_VERSION)
                || (key.startsWith(MEDIA_PREFIX) && key !== MEDIA_CACHE)).map(key => caches.delete(key))))
            .then(() => self.clients.claim())
    );
});

// 우리 사이트 파일만: 새 버전을 먼저 받아 오고, 인터넷이 없으면 저장해 둔 것을 보여준다
self.addEventListener('fetch', event => {
    const request = event.request;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;
    if (deferredURLs.has(url.href) && !request.headers.has('range')) {
        event.respondWith(caches.open(MEDIA_CACHE).then(cache => cacheMedia(cache, url.href)).catch(() => fetch(request)));
        return;
    }
    event.respondWith(
        fetch(request, {cache: 'no-cache'})
            .then(response => {
                if (response.ok) {
                    const copy = response.clone();
                    event.waitUntil(caches.open(CACHE_VERSION).then(cache => cache.put(request, copy)).catch(() => {}));
                }
                return response;
            })
            .catch(async () => {
                const cache = await caches.open(CACHE_VERSION);
                const cached = await cache.match(request);
                if (cached) return cached;
                if (request.mode === 'navigate') {
                    const page = await cache.match(new URL('index.html', self.registration.scope).href)
                        || await cache.match(self.registration.scope);
                    if (page) return page;
                }
                return Response.error();
            })
    );
});
