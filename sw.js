var CACHE_NAME = 'wasteland-page-v12';

self.addEventListener('install', function(e) {
        e.waitUntil(
                caches.open(CACHE_NAME).then(function(cache) {
                        return Promise.all([
                                fetch('./', { cache: 'reload' }).then(function(resp) {
                                        if (resp && resp.ok) return cache.put('./', resp);
                                }).catch(function() {}),
                                fetch('./index.html', { cache: 'reload' }).then(function(resp) {
                                        if (resp && resp.ok) return cache.put('./index.html', resp);
                                }).catch(function() {})
                        ]);
                }).then(function() {
                        return self.skipWaiting();
                })
        );
});

self.addEventListener('activate', function(e) {
        e.waitUntil(
                caches.keys().then(function(keys) {
                        return Promise.all(keys.map(function(k) {
                                if (k !== CACHE_NAME) return caches.delete(k);
                        }));
                }).then(function() {
                        return self.clients.claim();
                })
        );
});

self.addEventListener('message', function(e) {
        if (e.data && e.data.type === 'cache-now') {
                var reply = function(ok, err) {
                        if (e.ports && e.ports[0]) {
                                e.ports[0].postMessage({ ok: ok, error: err || null });
                        }
                };
                e.waitUntil(
                        caches.open(CACHE_NAME).then(function(cache) {
                                return fetch('./', { cache: 'reload' }).then(function(resp) {
                                        if (!resp || !resp.ok) {
                                                throw new Error('获取页面失败 (' + (resp ? resp.status : '无响应') + ')');
                                        }
                                        return cache.put('./', resp);
                                });
                        }).then(function() {
                                return caches.open(CACHE_NAME);
                        }).then(function(cache) {
                                return fetch('./index.html', { cache: 'reload' }).then(function(resp) {
                                        if (resp && resp.ok) return cache.put('./index.html', resp);
                                }).catch(function() {});
                        }).then(function() {
                                reply(true);
                        }).catch(function(err) {
                                reply(false, err && err.message ? err.message : String(err));
                        })
                );
        }
});

function cachedPage(cache, req) {
        return cache.match(req).then(function(hit) {
                if (hit) return hit;
                return cache.match('./').then(function(root) {
                        if (root) return root;
                        return cache.match('./index.html');
                });
        });
}

function isPageRequest(req) {
        if (req.mode === 'navigate') return true;
        var accept = req.headers && req.headers.get('accept');
        return !!accept && accept.indexOf('text/html') >= 0;
}

self.addEventListener('fetch', function(e) {
        var req = e.request;
        if (req.method !== 'GET') return;
        if (new URL(req.url).origin !== self.location.origin) return;
        e.respondWith(
                caches.open(CACHE_NAME).then(function(cache) {
                        return cache.match(req).then(function(hit) {
                                if (!hit && isPageRequest(req)) {
                                        return cachedPage(cache, req).then(function(page) {
                                                if (page) hit = page;
                                                return serve(cache, req, hit);
                                        });
                                }
                                return serve(cache, req, hit);
                        });
                })
        );
});

function serve(cache, req, hit) {
        fetch(req, { cache: 'no-cache' }).then(function(resp) {
                if (resp && resp.ok) {
                        var copy = resp.clone();
                        cache.put(req, copy).catch(function() {});
                }
        }).catch(function() {});
        if (hit) return hit;
        return fetch(req, { cache: 'no-cache' }).then(function(resp) {
                if (resp && resp.ok) {
                        var copy = resp.clone();
                        cache.put(req, copy).catch(function() {});
                }
                return resp;
        }).catch(function() {
                if (isPageRequest(req)) {
                        return cachedPage(cache, req).then(function(page) {
                                if (page) return page;
                                return new Response('offline and not cached', { status: 504, statusText: 'offline' });
                        });
                }
                return new Response('offline and not cached', { status: 504, statusText: 'offline' });
        });
}
