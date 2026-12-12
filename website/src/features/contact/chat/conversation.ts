import { reportError, track } from "../../shell/analytics";
import { hostStorage } from "@heywood.dev/browser-phone/storage";

const origin =
  (import.meta.env.DEV && import.meta.env.VITE_INBOX_ORIGIN) || "https://inbox.heywood.dev";
const api = new URL("/api/visitor/", origin);
const readKey = "heywood.dev.chat.read";

export interface Message {
  id: number;
  sender: "visitor" | "owner";
  text: string;
  createdAt: number;
}

function isMessage(value: unknown): value is Message {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    Number.isSafeInteger(value.id) &&
    value.id > 0 &&
    "sender" in value &&
    (value.sender === "visitor" || value.sender === "owner") &&
    "text" in value &&
    typeof value.text === "string" &&
    "createdAt" in value &&
    typeof value.createdAt === "number" &&
    Number.isFinite(new Date(value.createdAt).getTime())
  );
}

interface Conversation {
  messages: Message[];
  read: number;
  unavailable: boolean;
}

const empty: Conversation = { messages: [], read: 0, unavailable: false };

export function createConversation(
  fetcher: typeof fetch = (...args) => fetch(...args),
  storage = hostStorage(),
) {
  const subscribers = new Set<() => void>();
  const receivers = new Set<(message: Message) => void>();
  let current = empty;
  let socket: WebSocket | undefined;
  let reconnect: ReturnType<typeof setTimeout> | undefined;
  let failureCount = 0;
  let pending: { clientId: string; text: string } | undefined;
  let requestId = 0;

  function update(next: Partial<Conversation>) {
    current = { ...current, ...next };
    for (const listener of subscribers) listener();
  }

  function readCursor() {
    try {
      const value = storage.getItem(readKey);
      return value === null ? undefined : Number(value) || 0;
    } catch {
      return undefined;
    }
  }

  function markRead(id: number) {
    const read = Math.max(id, current.read, readCursor() ?? 0);
    if (read !== current.read) update({ read });
    try {
      storage.setItem(readKey, String(read));
    } catch {
      // The current tab still has the conversation when storage is blocked.
    }
  }

  async function request(path: string, body?: object) {
    const response = await fetcher(new URL(path, api), {
      credentials: "include",
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
      ...(body && {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    });
    if (!response.ok) throw new Error("Chat request failed");
    return response;
  }

  async function establishSession() {
    const establish = () => request("session", {});
    if (navigator.locks) await navigator.locks.request("heywood.dev.chat.session", establish);
    else await establish();
  }

  async function refresh() {
    const id = ++requestId;
    try {
      const body: unknown = await (await request("messages")).json();
      if (id !== requestId) return;
      if (
        typeof body !== "object" ||
        body === null ||
        !("messages" in body) ||
        !Array.isArray(body.messages) ||
        !body.messages.every(isMessage)
      )
        throw new Error("Invalid conversation");
      const previous = current.messages.at(-1)?.id;
      update({ messages: body.messages, unavailable: false });
      if (body.messages.length === 0) {
        disconnect();
        return;
      }
      if (readCursor() === undefined) markRead(current.read);
      connect();
      if (previous !== undefined) {
        for (const message of body.messages) {
          if (message.id > previous && message.sender === "owner") {
            for (const receive of receivers) receive(message);
          }
        }
      }
    } catch {
      if (id === requestId && (readCursor() !== undefined || current.messages.length)) {
        update({ unavailable: true });
        disconnect();
        if (subscribers.size && !document.hidden) retry();
      }
    }
  }

  function retry() {
    socket = undefined;
    reconnect = setTimeout(resume, Math.min(1000 * 2 ** failureCount++, 30_000));
  }

  function connect() {
    if (socket || subscribers.size === 0 || document.hidden) return;
    clearTimeout(reconnect);
    const url = new URL("events", api);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    try {
      socket = new WebSocket(url);
    } catch {
      retry();
      return;
    }
    socket.onopen = () => {
      failureCount = 0;
      void refresh();
    };
    socket.onmessage = (event) => {
      if (event.data === "changed") void refresh();
    };
    socket.onclose = retry;
  }

  function disconnect() {
    clearTimeout(reconnect);
    if (socket) {
      socket.onclose = null;
      socket.close();
      socket = undefined;
    }
  }

  function resume() {
    if (document.hidden) {
      disconnect();
      return;
    }
    const read = readCursor();
    if (read === undefined && current.messages.length === 0) return;
    if (read !== undefined && read > current.read) update({ read });
    void refresh();
  }

  function onStorage(event: StorageEvent) {
    if (event.key === readKey) resume();
  }

  return {
    snapshot: () => current,
    serverSnapshot: () => empty,
    markRead,
    recover() {
      if (readCursor() === undefined && current.messages.length === 0) void refresh();
    },
    subscribe(this: void, listener: () => void) {
      subscribers.add(listener);
      if (subscribers.size === 1) {
        window.addEventListener("focus", resume);
        window.addEventListener("online", resume);
        window.addEventListener("storage", onStorage);
        document.addEventListener("visibilitychange", resume);
        resume();
      }
      return () => {
        subscribers.delete(listener);
        if (subscribers.size > 0) return;
        window.removeEventListener("focus", resume);
        window.removeEventListener("online", resume);
        window.removeEventListener("storage", onStorage);
        document.removeEventListener("visibilitychange", resume);
        disconnect();
      };
    },
    onReply(receive: (message: Message) => void) {
      receivers.add(receive);
      return () => receivers.delete(receive);
    },
    async send(text: string) {
      if (pending?.text !== text) pending = { clientId: crypto.randomUUID(), text };
      const attempt = pending;
      await establishSession();
      markRead(current.read);
      try {
        const body: unknown = await (await request("messages", attempt)).json();
        if (
          typeof body !== "object" ||
          body === null ||
          !("message" in body) ||
          !isMessage(body.message) ||
          body.message.sender !== "visitor" ||
          body.message.text !== text
        )
          throw new Error("Missing message receipt");
        track("chat sent");
        pending = undefined;
        if (current.messages.length === 0) update({ messages: [body.message], unavailable: false });
      } catch (error) {
        reportError(error);
        throw error;
      } finally {
        void refresh();
      }
    },
  };
}

export const conversation = createConversation();
