import { observeJob } from "@heywood.dev/telemetry/worker";
import { buildPushPayload } from "@block65/webcrypto-web-push";
import { empty, error, isObject, type Env } from "./http";

type Delivery = {
  endpoint: string;
  p256dh: string;
  auth: string;
  thread: string;
  message: number;
  attempts: number;
};

function pushEndpoint(value: unknown): value is string {
  if (typeof value !== "string" || value.length > 2048 || !URL.canParse(value)) return false;
  const { protocol, hostname, port, username, password } = new URL(value);
  if (protocol !== "https:" || port || username || password) return false;
  return (
    hostname === "fcm.googleapis.com" ||
    hostname === "web.push.apple.com" ||
    hostname === "updates.push.services.mozilla.com" ||
    hostname.endsWith(".notify.windows.com")
  );
}

export class Notifications {
  private readonly sql: SqlStorage;
  private readonly env: Env;

  constructor(
    sql: SqlStorage,
    env: Env,
    private readonly ctx: DurableObjectState,
  ) {
    this.sql = sql;
    this.env = env;
    sql.exec(`
      CREATE TABLE IF NOT EXISTS devices (
        endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL, auth TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS pending (
        endpoint TEXT NOT NULL REFERENCES devices(endpoint) ON DELETE CASCADE,
        thread TEXT NOT NULL, message INTEGER NOT NULL, due INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(endpoint, thread)
      );
    `);
  }

  subscribe(method: string, body: Record<string, unknown>) {
    const { endpoint, keys } = body;
    if (method === "DELETE" && typeof endpoint === "string") {
      this.sql.exec("DELETE FROM devices WHERE endpoint = ?", endpoint);
      return empty();
    }
    if (method === "POST") {
      if (
        !pushEndpoint(endpoint) ||
        !isObject(keys) ||
        typeof keys.p256dh !== "string" ||
        !/^B[A-Za-z0-9_-]{86}$/.test(keys.p256dh) ||
        typeof keys.auth !== "string" ||
        !/^[A-Za-z0-9_-]{22}$/.test(keys.auth)
      ) {
        return error(400, "Invalid push subscription");
      }
      if (!this.configured()) return error(503, "Notifications unavailable");
      this.sql.exec(
        `INSERT INTO devices VALUES (?, ?, ?) ON CONFLICT(endpoint)
         DO UPDATE SET auth = excluded.auth, p256dh = excluded.p256dh`,
        endpoint,
        keys.p256dh,
        keys.auth,
      );
      return empty();
    }
    if (method !== "GET") return error(405, "Unsupported method");
    if (!this.configured()) return error(503, "Notifications unavailable");
    return Response.json({ publicKey: this.env.VAPID_PUBLIC_KEY });
  }

  private configured() {
    return this.env.VAPID_PUBLIC_KEY && this.env.VAPID_PRIVATE_KEY && this.env.VAPID_SUBJECT;
  }

  enqueue(thread: string, message: number) {
    return (
      this.sql.exec(
        `INSERT OR REPLACE INTO pending (endpoint, thread, message, due)
       SELECT endpoint, ?, ?, ? FROM devices`,
        thread,
        message,
        Date.now(),
      ).rowsWritten > 0
    );
  }

  async sendDue(storage: DurableObjectStorage) {
    const due = this.sql
      .exec<Delivery>(
        `SELECT * FROM pending JOIN devices USING(endpoint)
       WHERE due <= ? ORDER BY due LIMIT 8`,
        Date.now(),
      )
      .toArray();
    if (due.length) {
      await storage.setAlarm(Date.now() + 30_000);
      await Promise.all(due.map((row) => this.send(row)));
    }
    const { next } = this.sql
      .exec<{ next: number | null }>("SELECT min(due) AS next FROM pending")
      .one();
    if (next !== null) await storage.setAlarm(next);
  }

  private async send(row: Delivery) {
    const { endpoint, p256dh, auth, thread, message, attempts } = row;
    try {
      await observeJob(
        "inbox-api",
        this.env.POSTHOG_KEY,
        "push delivery",
        async () => {
          const payload = await buildPushPayload(
            { data: { threadId: thread }, options: { ttl: 3600, topic: thread.slice(0, 32) } },
            { endpoint, expirationTime: null, keys: { p256dh, auth } },
            {
              publicKey: this.env.VAPID_PUBLIC_KEY,
              privateKey: this.env.VAPID_PRIVATE_KEY,
              subject: this.env.VAPID_SUBJECT,
            },
          );
          const response = await fetch(endpoint, {
            ...payload,
            redirect: "manual",
            signal: AbortSignal.timeout(10_000),
          });
          if (response.status === 404 || response.status === 410) {
            this.sql.exec("DELETE FROM devices WHERE endpoint = ? AND auth = ?", endpoint, auth);
            return;
          }
          if (response.ok) {
            this.sql.exec(
              "DELETE FROM pending WHERE endpoint = ? AND message = ?",
              endpoint,
              message,
            );
            return;
          }
          throw new Error("Push rejected");
        },
        this.ctx,
      );
      return;
    } catch {
      console.warn("Push request failed");
    }
    const delay = Math.min(3600, 30 * 2 ** attempts) * 1000;
    this.sql.exec(
      "UPDATE pending SET attempts = attempts + 1, due = ? WHERE endpoint = ? AND message = ?",
      Date.now() + delay,
      endpoint,
      message,
    );
  }
}
