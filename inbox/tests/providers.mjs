import { exportJWK, generateKeyPair, SignJWT } from "jose";
import app from "../src/server/index.ts";
export { Inbox } from "../src/server/index.ts";

const endpoint = "https://web.push.apple.com/test";

function encode(buffer) {
  return btoa(String.fromCharCode(...new Uint8Array(buffer)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export default {
  async test(_controller, env) {
    const issuer = "https://" + env.ACCESS_TEAM;
    const { INBOX_ORIGIN: admin, SITE_ORIGIN: site, OWNER_EMAIL: owner } = env;
    const keys = await generateKeyPair("RS256");
    const jwk = await exportJWK(keys.publicKey);
    const device = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
      "deriveBits",
    ]);
    const p256dh = encode(await crypto.subtle.exportKey("raw", device.publicKey));
    const auth = encode(crypto.getRandomValues(new Uint8Array(16)));
    const subscription = { endpoint, keys: { p256dh, auth } };
    const telemetry = [];
    let received = false;
    globalThis.fetch = async (url, init) => {
      const request = new Request(url, init);
      if (new URL(request.url).hostname === "us.i.posthog.com") {
        const payload = await request.text();
        assert(
          !payload.includes(endpoint) && !payload.includes(owner) && !payload.includes(p256dh),
          "Private data in telemetry",
        );
        telemetry.push(JSON.parse(payload));
        return new Response(null, { status: 200 });
      }
      if (request.url === issuer + "/cdn-cgi/access/certs") return Response.json({ keys: [jwk] });
      assert(request.url === endpoint, "Unexpected request");
      assert(request.headers.get("content-encoding") === "aes128gcm", "Missing encryption");
      assert(
        request.headers.get("authorization")?.startsWith("vapid t="),
        "Missing VAPID signature",
      );
      assert((await request.arrayBuffer()).byteLength === 4096, "Expected a padded record");
      received = true;
      return new Response(null, { status: 201 });
    };
    async function subscribe(email, audience, key = keys.privateKey) {
      const token = await new SignJWT({ email })
        .setProtectedHeader({ alg: "RS256" })
        .setExpirationTime("1h")
        .setIssuer(issuer)
        .setAudience(audience)
        .sign(key);
      return app.fetch(
        new Request(admin + "/api/admin/push", {
          method: "POST",
          headers: {
            origin: admin,
            "cf-access-jwt-assertion": token,
            "content-type": "application/json",
          },
          body: JSON.stringify(subscription),
        }),
        env,
      );
    }
    assert((await subscribe("other@example.org", "inbox")).status === 401, "Wrong owner allowed");
    assert((await subscribe(owner, "other")).status === 401, "Wrong audience allowed");
    const outsider = await generateKeyPair("RS256");
    assert(
      (await subscribe(owner, "inbox", outsider.privateKey)).status === 401,
      "Untrusted key allowed",
    );
    assert((await subscribe(owner, "inbox")).status === 204, "Could not subscribe");
    async function post(path, body, cookie = "") {
      return app.fetch(
        new Request(admin + "/api/visitor/" + path, {
          method: "POST",
          headers: { origin: site, cookie, "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
        env,
      );
    }
    const session = await post("session", {});
    const cookie = session.headers.get("set-cookie");
    assert(cookie.startsWith("__Host-") && cookie.includes("; Secure"), "Insecure cookie");
    const sent = await post(
      "messages",
      { clientId: crypto.randomUUID(), text: "Hi" },
      cookie.split(";")[0],
    );
    assert(sent.ok, "Message rejected");
    for (let i = 0; i < 30 && !received; i++)
      await new Promise((resolve) => setTimeout(resolve, 50));
    assert(
      telemetry.some((payload) => payload.resourceLogs),
      "Missing Worker logs",
    );
    assert(
      telemetry.some((payload) =>
        payload.batch?.some(
          (item) =>
            item.event === "visitor message accepted" &&
            item.properties.operation === "POST /api/visitor/messages" &&
            item.properties.status === 200,
        ),
      ),
      "Missing visitor request event",
    );
    assert(received, "The push service did not receive a valid request");
  },
};
