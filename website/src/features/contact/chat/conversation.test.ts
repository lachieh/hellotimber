// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vite-plus/test";
import { memoryStorage } from "@hellotimber/browser-phone/storage";
import { createConversation } from "./conversation";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("restores replies on return and delivers only fresh replies to the handset", async () => {
  const storage = memoryStorage();
  const messages = [{ id: 1, sender: "visitor", text: "Bo: Hi", createdAt: 1733610000000 }];
  const fetcher = vi.fn<typeof fetch>(async (url, init) => {
    if (url instanceof URL && url.pathname.endsWith("/session"))
      return new Response(null, { status: 204 });
    if (init?.method === "POST") return Response.json({ message: messages[0] });
    return Response.json({ messages });
  });
  const first = createConversation(fetcher, storage);
  const stop = first.subscribe(() => {});
  expect(fetcher).not.toHaveBeenCalled();
  stop();
  await first.send("Bo: Hi");
  messages.push({ id: 2, sender: "owner", text: "Hi Bo!", createdAt: 1733610001000 });
  let changed = () => {};
  const close = vi.fn();
  vi.stubGlobal(
    "WebSocket",
    class {
      constructor(readonly url: URL) {
        expect(url.pathname).toBe("/api/visitor/events");
        changed = () => this.onmessage?.(new MessageEvent("message", { data: "changed" }));
      }
      onmessage?: (event: MessageEvent) => void;
      close = close;
    },
  );
  const returning = createConversation(fetcher, storage);
  const receive = vi.fn();
  returning.onReply(receive);
  const unsubscribe = returning.subscribe(() => {});
  await vi.waitFor(() => expect(returning.snapshot().messages).toEqual(messages));
  expect(returning.snapshot().read).toBe(0);
  expect(receive).not.toHaveBeenCalled();
  returning.markRead(2);

  messages.push({ id: 3, sender: "owner", text: "One more thing", createdAt: 1733610002000 });
  changed();
  await vi.waitFor(() => expect(receive).toHaveBeenCalledWith(messages[2]));
  changed();
  window.dispatchEvent(new Event("focus"));
  await vi.waitFor(() => expect(returning.snapshot().messages).toEqual(messages));
  unsubscribe();
  expect(close).toHaveBeenCalledOnce();

  const later = createConversation(fetcher, storage);
  const finish = later.subscribe(() => {});
  await vi.waitFor(() => expect(later.snapshot().messages).toEqual(messages));
  expect(later.snapshot().read).toBe(2);
  expect(receive).toHaveBeenCalledOnce();
  finish();
});
