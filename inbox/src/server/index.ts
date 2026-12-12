import { observeRequest, observeJob } from "@heywood.dev/telemetry/worker";
import { DurableObject } from "cloudflare:workers";
import { digest, empty, error, jsonObject, serve, visitorSession, type Env } from "./http";
import { Notifications } from "./push";

export default {
  fetch(request, env, ctx) {
    return observeRequest("inbox-api", env.POSTHOG_KEY, request, () => serve(request, env), ctx);
  },
} satisfies ExportedHandler<Env>;

type Message = {
  id: number;
  sender: "visitor" | "owner";
  text: string;
  createdAt: number;
};

type Participant = { sender: "visitor"; source: string } | { sender: "owner" };

export class Inbox extends DurableObject<Env> {
  private readonly sql = this.ctx.storage.sql;
  private readonly notifications = new Notifications(this.sql, this.env, this.ctx);

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS threads (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0,
        blocked INTEGER NOT NULL DEFAULT 0, readThrough INTEGER NOT NULL DEFAULT 0
      );
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY, thread TEXT NOT NULL REFERENCES threads(id),
        sender TEXT NOT NULL, clientId TEXT NOT NULL, text TEXT NOT NULL, createdAt INTEGER NOT NULL,
        UNIQUE(thread, sender, clientId)
      );
      CREATE INDEX IF NOT EXISTS history ON messages(thread, id);
      CREATE TABLE IF NOT EXISTS limits (
        source TEXT PRIMARY KEY, start INTEGER NOT NULL, count INTEGER NOT NULL
      );
    `);
  }

  async fetch(request: Request) {
    const path = new URL(request.url).pathname;
    const { method } = request;
    if (path === "/healthz") {
      this.sql.exec("SELECT id FROM threads LIMIT 1").toArray();
      return new Response("ok", { headers: { "cache-control": "no-store" } });
    }
    const body = method === "GET" ? {} : await jsonObject(request);
    if (body instanceof Response) return body;
    if (path.startsWith("/api/visitor/")) {
      const session = visitorSession(request, this.env);
      if (path === "/api/visitor/session" && method === "POST") return session.establish();
      if (!session.token) {
        if (path === "/api/visitor/messages" && method === "GET")
          return Response.json({ messages: [] });
        return error(401, "Start a conversation first");
      }
      const thread = await digest(session.token);
      if (path === "/api/visitor/events") return this.listen(request, thread);
      if (path === "/api/visitor/messages") {
        if (method === "GET") return this.history(thread);
        if (method === "POST") {
          const source = await digest(request.headers.get("cf-connecting-ip") ?? "local");
          return this.send(thread, { sender: "visitor", source }, body);
        }
      }
    }
    if (path === "/api/admin/events") return this.listen(request, "admin");
    if (path === "/api/admin/push") return this.notifications.subscribe(method, body);
    if (path === "/api/admin/threads" && method === "GET") return this.threads();
    const route = /^\/api\/admin\/threads\/([a-f0-9]{64})(\/messages)?$/.exec(path);
    if (route) {
      const thread = route[1]!;
      if (!this.sql.exec("SELECT id FROM threads WHERE id = ?", thread).next().value) {
        return error(404, "Conversation not found");
      }
      if (route[2]) {
        if (method === "GET") return this.history(thread);
        if (method === "POST") return this.send(thread, { sender: "owner" }, body);
      } else if (method === "PATCH") return this.update(thread, body);
    }
    return error(404, "Unknown path");
  }

  private listen(request: Request, tag: string) {
    if (request.method !== "GET" || request.headers.get("upgrade")?.toLowerCase() !== "websocket") {
      return error(426, "Expected a WebSocket");
    }
    const sockets = new WebSocketPair();
    this.ctx.acceptWebSocket(sockets[1], [tag]);
    return new Response(null, { status: 101, webSocket: sockets[0] });
  }

  webSocketMessage(socket: WebSocket) {
    socket.close(1008, "Use HTTP to send messages");
  }

  webSocketClose(socket: WebSocket) {
    socket.close(1000);
  }

  private notify(tag: string) {
    for (const socket of this.ctx.getWebSockets(tag)) {
      if (socket.readyState === WebSocket.OPEN) socket.send("changed");
    }
  }

  private history(thread: string) {
    const messages = this.sql
      .exec<Message>(
        "SELECT id, sender, text, createdAt FROM messages WHERE thread = ? ORDER BY id",
        thread,
      )
      .toArray();
    return Response.json({ messages });
  }

  private threads() {
    const rows = this.sql
      .exec(`
      SELECT t.id, t.name, t.archived, t.blocked, last.text AS lastMessage, last.createdAt AS updatedAt,
        (SELECT count(*) FROM messages WHERE thread = t.id AND sender = 'visitor'
          AND id > t.readThrough) AS unread
      FROM threads t JOIN messages last ON last.id = (SELECT max(id) FROM messages WHERE thread = t.id)
      ORDER BY last.id DESC
    `)
      .toArray();
    return Response.json({
      threads: rows.map((row) => ({ ...row, archived: !!row.archived, blocked: !!row.blocked })),
    });
  }

  private update(thread: string, body: Record<string, unknown>) {
    const { archived, blocked, readThrough } = body;
    if (
      (archived !== undefined && typeof archived !== "boolean") ||
      (blocked !== undefined && typeof blocked !== "boolean") ||
      (readThrough !== undefined &&
        (!Number.isSafeInteger(readThrough) ||
          !this.sql
            .exec("SELECT id FROM messages WHERE thread = ? AND id = ?", thread, readThrough)
            .next().value)) ||
      (archived === undefined && blocked === undefined && readThrough === undefined)
    ) {
      return error(400, "Invalid conversation update");
    }
    this.ctx.storage.transactionSync(() => {
      this.sql.exec(
        `UPDATE threads SET archived = coalesce(?, archived), blocked = coalesce(?, blocked),
         readThrough = max(readThrough, ?) WHERE id = ?`,
        archived === undefined ? null : Number(archived),
        blocked === undefined ? null : Number(blocked),
        readThrough ?? 0,
        thread,
      );
      if (blocked) this.sql.exec("DELETE FROM pending WHERE thread = ?", thread);
      else if (readThrough)
        this.sql.exec("DELETE FROM pending WHERE thread = ? AND message <= ?", thread, readThrough);
    });
    this.notify("admin");
    return empty();
  }

  private async send(thread: string, participant: Participant, body: Record<string, unknown>) {
    const { clientId, text } = body;
    const { sender } = participant;
    if (
      typeof clientId !== "string" ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(clientId) ||
      typeof text !== "string" ||
      !text.trim() ||
      text.length > 459 ||
      (sender === "owner" && !/^[ -~]{1,160}$/.test(text))
    ) {
      return error(400, "Invalid message");
    }

    const previous = this.sql
      .exec<Message>(
        "SELECT id, sender, text, createdAt FROM messages WHERE thread = ? AND sender = ? AND clientId = ?",
        thread,
        sender,
        clientId,
      )
      .next().value;
    if (previous) {
      return previous.text === text
        ? Response.json({ message: previous })
        : error(409, "Message ID already used");
    }

    const createdAt = Date.now();
    if (this.sql.exec("SELECT id FROM threads WHERE id = ? AND blocked = 1", thread).next().value) {
      return error(403, "Conversation blocked");
    }
    if (participant.sender === "visitor") {
      this.sql.exec("DELETE FROM limits WHERE start <= ?", createdAt - 60_000);
      const { count } = this.sql
        .exec<{ count: number }>(
          `INSERT INTO limits VALUES (?, ?, 1)
         ON CONFLICT(source) DO UPDATE SET count = count + 1 RETURNING count`,
          participant.source,
          createdAt,
        )
        .one();
      if (count > 10) return error(429, "Too many messages. Try again in a minute.");
    }

    const { message, pending } = this.ctx.storage.transactionSync(() => {
      if (sender === "visitor") {
        const name = /^([^:]{0,10}): /.exec(text)?.[1]?.trim() || "Anonymous";
        this.sql.exec(
          "INSERT INTO threads (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET archived = 0",
          thread,
          name,
        );
      }
      const message = this.sql
        .exec<Message>(
          `INSERT INTO messages (thread, sender, clientId, text, createdAt) VALUES (?, ?, ?, ?, ?)
         RETURNING id, sender, text, createdAt`,
          thread,
          sender,
          clientId,
          text,
          createdAt,
        )
        .one();
      return {
        message,
        pending: sender === "visitor" && this.notifications.enqueue(thread, message.id),
      };
    });
    if (pending) await this.ctx.storage.setAlarm(createdAt);
    this.notify("admin");
    this.notify(thread);
    return Response.json({ message });
  }

  async alarm() {
    await observeJob(
      "inbox-api",
      this.env.POSTHOG_KEY,
      "push alarm",
      () => this.notifications.sendDue(this.ctx.storage),
      this.ctx,
    );
  }
}
