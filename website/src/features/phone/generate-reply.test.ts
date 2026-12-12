import { describe, expect, it } from "vite-plus/test";
import { PERSONAS } from "../about/people";
import {
  cannedReply,
  generateReply,
  MAX_HISTORY,
  MAX_SMS_CHARS,
  SMS_MODEL,
  validateSmsRequest,
} from "./generate-reply";
import type { MessagesClient, SmsTurn } from "./generate-reply";

const rachel = PERSONAS[0];

function fakeClient(reply: string | Error) {
  const calls: {
    model: string;
    max_tokens: number;
    thinking: { type: "disabled" };
    system: string;
    messages: { role: "user" | "assistant"; content: string }[];
  }[] = [];
  const client: MessagesClient = {
    messages: {
      create(req) {
        calls.push(req);
        if (reply instanceof Error) return Promise.reject(reply);
        return Promise.resolve({ content: [{ type: "text", text: reply }] });
      },
    },
  };
  return { client, calls };
}

describe("validateSmsRequest", () => {
  it("never sends a visitor's message to the Lachlan persona", () => {
    expect(validateSmsRequest({ contactId: "lachlan", text: "Private message" }).ok).toBe(false);
  });

  it("accepts a valid request and resolves the contact", () => {
    const result = validateSmsRequest({
      contactId: "recruiter-rachel",
      text: "hi there",
      history: [{ who: "me", text: "earlier" }],
    });
    if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
    expect(result.contact.id).toBe("recruiter-rachel");
    expect(result.request.history).toHaveLength(1);
  });

  it("treats a missing history as empty", () => {
    const result = validateSmsRequest({ contactId: "recruiter-rachel", text: "hi" });
    if (!result.ok) throw new Error(`expected ok, got: ${result.error}`);
    expect(result.request.history).toEqual([]);
  });

  it("rejects unknown contacts", () => {
    expect(validateSmsRequest({ contactId: "nobody", text: "hi", history: [] }).ok).toBe(false);
  });

  it("accepts three-part messages and rejects longer or empty text", () => {
    expect(validateSmsRequest({ contactId: "recruiter-rachel", text: "x".repeat(459) }).ok).toBe(
      true,
    );
    expect(validateSmsRequest({ contactId: "recruiter-rachel", text: "x".repeat(460) }).ok).toBe(
      false,
    );
    expect(validateSmsRequest({ contactId: "recruiter-rachel", text: "   " }).ok).toBe(false);
  });

  it("rejects oversized history and malformed entries", () => {
    const long: SmsTurn[] = Array.from({ length: MAX_HISTORY + 1 }, () => ({
      who: "me",
      text: "x",
    }));
    expect(
      validateSmsRequest({ contactId: "recruiter-rachel", text: "hi", history: long }).ok,
    ).toBe(false);
    expect(
      validateSmsRequest({
        contactId: "recruiter-rachel",
        text: "hi",
        history: [{ who: "someone", text: "x" }],
      }).ok,
    ).toBe(false);
    expect(validateSmsRequest(null).ok).toBe(false);
    expect(validateSmsRequest("nope").ok).toBe(false);
  });
});

describe("cannedReply", () => {
  it("cycles per thread based on how many replies were already sent", () => {
    expect(cannedReply(rachel, [])).toBe(rachel.canned[0]);
    const oneReply: SmsTurn[] = [
      { who: "me", text: "a" },
      { who: "them", text: "b" },
    ];
    expect(cannedReply(rachel, oneReply)).toBe(rachel.canned[1]);
    const wrap: SmsTurn[] = Array.from({ length: rachel.canned.length }, () => ({
      who: "them" as const,
      text: "x",
    }));
    expect(cannedReply(rachel, wrap)).toBe(rachel.canned[0]);
  });
});

describe("generateReply", () => {
  it("returns the canned reply when no client is available (no API key)", async () => {
    const reply = await generateReply({ createClient: () => null }, rachel, [], "hi");
    expect(reply).toBe(rachel.canned[0]);
  });

  it("returns the canned reply when the SDK call throws", async () => {
    const { client } = fakeClient(new Error("boom"));
    const reply = await generateReply({ createClient: () => client }, rachel, [], "hi");
    expect(reply).toBe(rachel.canned[0]);
  });

  it("returns the canned reply when the model returns empty text", async () => {
    const { client } = fakeClient("");
    const reply = await generateReply({ createClient: () => client }, rachel, [], "hi");
    expect(reply).toBe(rachel.canned[0]);
  });

  it("truncates model replies to 160 chars", async () => {
    const { client } = fakeClient("y".repeat(400));
    const reply = await generateReply({ createClient: () => client }, rachel, [], "hi");
    expect(reply).toBe("y".repeat(MAX_SMS_CHARS));
  });

  it("maps history to alternating roles with the new text last", async () => {
    const { client, calls } = fakeClient("gday!");
    const history: SmsTurn[] = [
      { who: "me", text: "first" },
      { who: "them", text: "second" },
    ];
    const reply = await generateReply({ createClient: () => client }, rachel, history, "third");
    expect(reply).toBe("gday!");
    expect(calls).toHaveLength(1);
    const call = calls[0]!;
    expect(call.model).toBe(SMS_MODEL);
    expect(SMS_MODEL).toBe("claude-haiku-5-5");
    // Haiku 5.5 thinks by default; thinking tokens would eat the 120-token reply budget.
    expect(call.thinking).toEqual({ type: "disabled" });
    expect(call.system).toContain(rachel.system);
    expect(call.messages).toEqual([
      { role: "user", content: "first" },
      { role: "assistant", content: "second" },
      { role: "user", content: "third" },
    ]);
  });

  it("drops leading 'them' turns so the message list starts with a user turn", async () => {
    const { client, calls } = fakeClient("ok");
    const history: SmsTurn[] = [
      { who: "them", text: "seeded testimonial" },
      { who: "me", text: "hello" },
      { who: "them", text: "reply" },
    ];
    await generateReply({ createClient: () => client }, rachel, history, "next");
    expect(calls[0]!.messages[0]).toEqual({ role: "user", content: "hello" });
  });
});

describe("contacts sanity for the API", () => {
  it("every contact has canned replies for fallback mode", () => {
    for (const c of PERSONAS) expect(c.canned.length, c.id).toBeGreaterThan(0);
  });
});

it("sanitises model punctuation and unsupported glyphs before truncating", async () => {
  const { client, calls } = fakeClient("‘Hi’ — … × 😀漢");
  expect(await generateReply({ createClient: () => client }, rachel, [], "hi")).toBe(
    "'Hi' - ... x ",
  );
  expect(calls[0]?.system).toContain("plain ASCII");
});
