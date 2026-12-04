// Minimal offline support: conference Wi-Fi is unreliable.
const CACHE = "chi-compass-v7";
const SHELL = ["/", "/plan", "/explore", "/card", "/settings", "/start", "/about", "/sync", "/data/programme.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()).then(sweep)
  );
});
// Network first, fall back to cache, for same-origin GET requests.
self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  // Organiser pages and API calls are never cached (they need a live, signed-in server check)
  if (url.pathname.startsWith("/admin") || url.pathname.startsWith("/api/")) return;
  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match("/")))
  );
});

// Notifications with an expiry (organiser announcements: 1 minute after sending) are closed once it passes
const sweep = () =>
  self.registration.getNotifications().then((list) => list.forEach((n) => n.data?.expires && Date.now() >= n.data.expires && n.close())).catch(() => {});

// Organiser announcements and meeting requests sent with Web Push: shown even when the app is closed.
self.addEventListener("push", (e) => {
  let d = { title: "CHI organizers", body: "", tag: "announcement", url: "/" };
  try {
    d = { ...d, ...e.data.json() };
  } catch {}
  if (d.expires && Date.now() >= d.expires) return e.waitUntil(sweep()); // arrived too late: don't show it
  const show = self.registration.showNotification(d.title, { body: d.body, tag: d.tag, icon: "/icon-512.png", badge: "/icon-512.png", data: { url: d.url, expires: d.expires }, requireInteraction: !!d.urgent, renotify: true });
  e.waitUntil(
    show.then(sweep).then(() =>
      d.expires
        ? new Promise((r) => setTimeout(r, Math.max(0, d.expires - Date.now()))).then(() =>
            self.registration.getNotifications({ tag: d.tag }).then((list) => list.forEach((n) => n.close()))
          )
        : undefined
    )
  );
});
// The app (or any later wake-up) also asks for a sweep, in case the browser stopped the timer above
self.addEventListener("message", (e) => {
  if (e.data === "sweep-notifications") e.waitUntil(sweep());
});
// Tapping the notification opens (or focuses) the app
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = e.notification.data?.url || "/";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      const open = list.find((c) => new URL(c.url).origin === location.origin);
      return open ? open.focus().then((c) => c.navigate(url)) : self.clients.openWindow(url);
    })
  );
});
