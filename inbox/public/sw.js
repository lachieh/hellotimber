self.addEventListener("push", (event) => {
  const { threadId } = event.data.json();
  event.waitUntil(
    self.registration.showNotification("New message on heywood.dev", {
      icon: "/icon-192.png",
      tag: threadId,
      data: { threadId },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(openInbox(event.notification.data?.threadId));
});

async function openInbox(threadId) {
  const url = new URL("/", self.location.origin);
  if (threadId) url.searchParams.set("thread", threadId);
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const inbox = windows.find((client) => new URL(client.url).pathname === "/");
  if (!inbox) return self.clients.openWindow(url.href);
  if (threadId) inbox.postMessage({ threadId });
  return inbox.focus();
}
