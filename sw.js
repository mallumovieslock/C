// CA Inter Study Tracker — Service Worker v3
const CACHE_NAME = 'ca-study-v3';
const OFFLINE_URLS = [
  './',
  './index.html',
  'https://fonts.googleapis.com/css2?family=Space+Mono:ital,wght@0,400;0,700;1,400&family=Sora:wght@300;400;500;600;700&display=swap'
];

// ─── INSTALL: Cache all shell assets ───
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(OFFLINE_URLS).catch(() => cache.add('./index.html'));
    }).then(() => self.skipWaiting())
  );
});

// ─── ACTIVATE: Clean old caches ───
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ─── FETCH: Offline-first for app shell ───
self.addEventListener('fetch', event => {
  const req = event.request;
  // Only handle GET requests
  if(req.method !== 'GET') return;
  // For navigation requests: serve index.html from cache
  if(req.mode === 'navigate') {
    event.respondWith(
      fetch(req).catch(() => caches.match('./index.html'))
    );
    return;
  }
  // For assets: cache-first strategy
  event.respondWith(
    caches.match(req).then(cached => {
      if(cached) return cached;
      return fetch(req).then(response => {
        if(!response || response.status !== 200 || response.type === 'opaque') return response;
        const clone = response.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
        return response;
      }).catch(() => caches.match('./index.html'));
    })
  );
});

// ─── PUSH NOTIFICATIONS (background) ───
self.addEventListener('push', event => {
  let data = { title: 'CA Study', body: 'Time to study!' };
  try { data = event.data.json(); } catch(e) {}
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">⚡</text></svg>',
      badge: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">⚡</text></svg>',
      vibrate: [200, 100, 200],
      tag: 'ca-study',
      requireInteraction: false,
      actions: [
        { action: 'open', title: '📖 Open App' },
        { action: 'dismiss', title: 'Dismiss' }
      ]
    })
  );
});

// ─── NOTIFICATION CLICK ───
self.addEventListener('notificationclick', event => {
  event.notification.close();
  if(event.action === 'dismiss') return;
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      if(clientList.length > 0) {
        return clientList[0].focus();
      }
      return clients.openWindow('./');
    })
  );
});

// ─── BACKGROUND SYNC (for deferred log saves) ───
self.addEventListener('sync', event => {
  if(event.tag === 'sync-logs') {
    event.waitUntil(
      // Data is already in localStorage, just notify
      self.registration.showNotification('CA Study Synced', {
        body: 'Your study logs are saved',
        tag: 'sync',
        silent: true
      }).catch(() => {})
    );
  }
});

// ─── PERIODIC BACKGROUND SYNC (study reminders) ───
self.addEventListener('periodicsync', event => {
  if(event.tag === 'daily-reminder') {
    event.waitUntil(
      self.registration.showNotification('📚 CA Study Reminder', {
        body: "Don't forget to study today! Keep your streak alive 🔥",
        icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">⚡</text></svg>',
        vibrate: [200, 100, 200],
        tag: 'daily-reminder',
        actions: [{ action: 'open', title: '📖 Study Now' }]
      })
    );
  }
});

// ─── MESSAGE from main thread ───
self.addEventListener('message', event => {
  if(event.data && event.data.type === 'TIMER_COMPLETE') {
    self.registration.showNotification('⏱ Timer Complete!', {
      body: event.data.message || 'Your study session is done. Save your log.',
      vibrate: [200, 100, 200, 100, 200],
      tag: 'timer-done',
      requireInteraction: true,
      actions: [{ action: 'open', title: '✓ Save Log' }]
    });
  }
  if(event.data && event.data.type === 'POMODORO_BREAK') {
    self.registration.showNotification('☕ Break Time!', {
      body: event.data.message || 'Pomodoro done! Take a short break.',
      vibrate: [200, 100, 200],
      tag: 'pomo',
    });
  }
  if(event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
