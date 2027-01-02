// Solo gli avvisi: le pagine non passano di qui e non si tiene niente in memoria.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* un avviso vuoto si mostra lo stesso: il telefono lo pretende */ }
  e.waitUntil(self.registration.showNotification(d.title || "Bestia", {
    body: d.body || "C'è una partita che ti aspetta", tag: d.tag, icon: "/icons/icon-192.png", badge: "/icons/avviso.png", lang: "it", data: { url: d.url || "/" },
  }));
});

/** Apre la partita: nell'app già aperta se c'è, se no in una finestra nuova. */
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || "/", self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil((async () => {
    const [open] = await self.clients.matchAll({ type: "window" });
    if (open) try { await open.navigate(url.href); return await open.focus(); } catch { /* non ancora comandata da qui: se ne apre un'altra */ }
    await self.clients.openWindow(url.href);
  })());
});
