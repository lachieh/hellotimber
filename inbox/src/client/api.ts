export interface Thread {
  id: string;
  name: string;
  lastMessage: string;
  updatedAt: number;
  unread: number;
  archived: boolean;
  blocked: boolean;
}

export interface Message {
  id: number;
  text: string;
  sender: "visitor" | "owner";
  createdAt: number;
}

function isThread(value: unknown): value is Thread {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "string" &&
    "name" in value &&
    typeof value.name === "string" &&
    "lastMessage" in value &&
    typeof value.lastMessage === "string" &&
    "updatedAt" in value &&
    typeof value.updatedAt === "number" &&
    "unread" in value &&
    typeof value.unread === "number" &&
    "archived" in value &&
    typeof value.archived === "boolean" &&
    "blocked" in value &&
    typeof value.blocked === "boolean"
  );
}

function isMessage(value: unknown): value is Message {
  return (
    typeof value === "object" &&
    value !== null &&
    "id" in value &&
    typeof value.id === "number" &&
    "text" in value &&
    typeof value.text === "string" &&
    "sender" in value &&
    (value.sender === "visitor" || value.sender === "owner") &&
    "createdAt" in value &&
    typeof value.createdAt === "number"
  );
}

export const accessDenied = new EventTarget();

export async function request(path: string, method = "GET", body?: unknown) {
  const response = await fetch("/api/admin" + path, {
    method,
    cache: "no-store",
    redirect: "manual",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
    signal: AbortSignal.timeout(15000),
  });
  if (response.type === "opaqueredirect" || response.status === 401 || response.status === 403) {
    accessDenied.dispatchEvent(new Event("denied"));
    throw new Error("Reload to sign in again.");
  }
  if (!response.ok) throw new Error("Couldn’t reach the inbox. Try again.");
  return response;
}

export function threadPath(id: string) {
  return "/threads/" + encodeURIComponent(id);
}

export async function readThreads() {
  const data: unknown = await (await request("/threads")).json();
  if (
    typeof data === "object" &&
    data &&
    "threads" in data &&
    Array.isArray(data.threads) &&
    data.threads.every(isThread)
  )
    return data.threads;
  throw new Error("Couldn’t load the inbox. Reload to try again.");
}

export async function readMessages(id: string) {
  const data: unknown = await (await request(threadPath(id) + "/messages")).json();
  if (
    typeof data === "object" &&
    data &&
    "messages" in data &&
    Array.isArray(data.messages) &&
    data.messages.every(isMessage)
  )
    return data.messages;
  throw new Error("Couldn’t load this conversation. Reload to try again.");
}
