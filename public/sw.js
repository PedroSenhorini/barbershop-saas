// Service worker só dos avisos (Web Push) de pedido novo. Não guarda cache
// nem funciona offline: o painel continua sempre buscando a versão nova.

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  event.waitUntil(
    self.registration.showNotification(data.title || "Talco", {
      body: data.body || "",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      data: { url: data.url || "/admin" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  // Só abre caminhos do próprio site.
  const raw = (event.notification.data && event.notification.data.url) || "/admin";
  const path = raw.startsWith("/") ? raw : "/admin";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      for (const win of windows) {
        if ("focus" in win) {
          win.navigate(path).catch(() => {});
          return win.focus();
        }
      }
      return self.clients.openWindow(path);
    }),
  );
});
