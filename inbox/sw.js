import { observeJob } from "@heywood.dev/telemetry/worker";

const key = import.meta.env.DEV ? undefined : import.meta.env.VITE_POSTHOG_KEY;

self.addEventListener("push", (event) => {
  event.waitUntil(
    observeJob("inbox-sw", key, "notification displayed", async () => {
      const { threadId } = event.data.json();
      await self.registration.showNotification("New message on heywood.dev", {
        icon: "/icon-192.png",
        tag: threadId,
        data: { threadId },
      });
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.waitUntil(
    observeJob("inbox-sw", key, "notification opened", async () => {
      event.notification.close();
      await openInbox(event.notification.data?.threadId);
    }),
  );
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
