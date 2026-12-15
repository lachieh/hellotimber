import { afterEach, expect, it, vi } from "vite-plus/test";
import {
  createFirmwarePhone,
  createMemoryStorage,
  describeFirmwareScreen,
} from "@heywood.dev/nokia-os";
import type { ScreenModel } from "@heywood.dev/phone-core";
import { homeFirmware } from "./firmware";
import { HOME_SIM } from "./home-runtime";
import { createPortfolioNetwork, NO_ANSWER_MS } from "./network";
import { createThreads } from "./threads";
import type { PhoneKey } from "@heywood.dev/phone-core";
import { generateReply, validateSmsRequest } from "./generate-reply";
import { LACHLAN, PERSONAS } from "../about/people";
import { createConversation } from "../contact/chat/conversation";

const number = PERSONAS[0].number;
const firmware = homeFirmware(() => {});
const describe = (screen: ScreenModel) => describeFirmwareScreen(firmware, screen);
function setup(fetcher = vi.fn<typeof fetch>(async () => Response.json({ reply: "Hello!" }))) {
  const storage = createMemoryStorage();
  const network = createPortfolioNetwork({
    storage,
    simId: "test",
    fetch: fetcher,
    now: () => new Date("2026-10-29T20:30:40Z"),
  });
  return { network, fetcher, storage };
}
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
it("uses the portfolio API for fictional contacts on Pages", async () => {
  vi.stubEnv("VITE_API_ORIGIN", "https://api.heywood.dev");
  const { network, fetcher } = setup();
  expect(await network.send({ number, text: "Hi" })).toBe("sent");
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://api.heywood.dev/api/sms");
});
it("posts a persona's history and delivers its reply with New York time", async () => {
  const { network, fetcher, storage } = setup();
  const deliver = vi.fn();
  network.subscribe(deliver);
  expect(await network.send({ number, text: "Hi" })).toBe("sent");
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledOnce());
  expect(fetcher.mock.calls[0]?.[0]).toBe("/api/sms");
  expect(requestBody(fetcher, 0)).toEqual({
    contactId: "recruiter-rachel",
    text: "Hi",
    history: [],
  });
  expect(deliver).toHaveBeenCalledWith({
    number,
    text: "Hello!",
    sentAt: { year: 2026, month: 10, day: 29, hour: 16, minute: 30, second: 40 },
  });
  expect(createThreads(storage, "test").read(number)).toEqual([
    { who: "me", text: "Hi" },
    { who: "them", text: "Hello!" },
  ]);
  await network.send({ number, text: "Again" });
  expect(requestBody(fetcher, 1).history).toHaveLength(2);
});
it("accepts other numbers without posting and fails rejected requests", async () => {
  const { network, fetcher } = setup(
    vi.fn(async () => {
      throw Error("offline");
    }),
  );
  expect(await network.send({ number: "12345", text: "hi" })).toBe("sent");
  expect(fetcher).not.toHaveBeenCalled();
  expect(await network.send({ number, text: "hi" })).toBe("failed");
});
it("settles sending on HTTP acceptance before reading the reply body", async () => {
  let finish: (value: unknown) => void = () => {};
  const body = new Promise((resolve) => {
    finish = resolve;
  });
  const response = Response.json({ reply: "unused" });
  vi.spyOn(response, "json").mockReturnValue(body);
  const { network } = setup(vi.fn(async () => response));
  const deliver = vi.fn();
  network.subscribe(deliver);
  expect(await network.send({ number, text: "hi" })).toBe("sent");
  expect(deliver).not.toHaveBeenCalled();
  finish({ reply: "Later" });
  await vi.waitFor(() => expect(deliver).toHaveBeenCalledOnce());
});
it("leaves personas unanswered and rejects unknown numbers", () => {
  vi.useFakeTimers();
  const { network } = setup();
  const control = { alerting: vi.fn(), connected: vi.fn(), released: vi.fn() };
  network.dial!({ number, emergency: false }, control);
  expect(control.connected).not.toHaveBeenCalled();
  vi.advanceTimersByTime(NO_ANSWER_MS);
  expect(control.released).toHaveBeenCalledOnce();
  network.dial!({ number: "12345", emergency: false }, control);
  expect(control.connected).not.toHaveBeenCalled();
  expect(control.released).toHaveBeenLastCalledWith(1);
  vi.advanceTimersByTime(NO_ANSWER_MS);
  expect(control.released).toHaveBeenCalledTimes(2);
});

function requestBody(fetcher: ReturnType<typeof setup>["fetcher"], index: number) {
  const body = fetcher.mock.calls[index]?.[1]?.body;
  if (typeof body !== "string") throw Error("Expected JSON request body");
  return JSON.parse(body);
}

function home(chat?: ReturnType<typeof createConversation>) {
  const storage = createMemoryStorage();
  const fetcher = vi.fn<typeof fetch>(async (_url, init) => {
    if (typeof init?.body !== "string") throw Error("Missing body");
    const request = validateSmsRequest(JSON.parse(init.body));
    if (!request.ok) throw Error(request.error);
    return Response.json({
      reply: await generateReply(
        { createClient: () => null },
        request.contact,
        request.request.history,
        request.request.text,
      ),
    });
  });
  const network = createPortfolioNetwork({
    storage,
    simId: HOME_SIM.id,
    chat,
    fetch: fetcher,
  });
  const phone = createFirmwarePhone(firmware, {
    boot: "skip",
    carrier: "LACHLAN",
    sim: HOME_SIM,
    storage,
    network,
    t9: {},
  });
  let now = 0;
  const wait = (ms: number) => {
    const end = now + ms;
    while (now < end) phone.tick(++now);
  };
  const press = (key: PhoneKey, held = 40) => {
    phone.send({ type: "down", key });
    wait(held);
    phone.send({ type: "up", key });
    wait(100);
  };
  phone.tick(0);
  press("power", 1000);
  wait(1000);
  return { phone, press, wait, fetcher };
}
function sendHi({ phone, press, wait }: ReturnType<typeof home>, recipient: string) {
  phone.navigate("menu/contact/chat");
  wait(1000);
  for (const digit of recipient) press(digit as PhoneKey);
  press("navi");
  wait(500);
  press("2");
  wait(1500);
  press("navi");
  wait(500);
  press("4");
  press("4");
  wait(1500);
  press("4");
  press("4");
  press("4");
  wait(1500);
  press("navi");
  wait(500);
  press("navi");
}

it("uses the homepage Chat to send to a persona and show its reply", async () => {
  const handset = home();
  sendHi(handset, number);
  const { phone, wait, fetcher } = handset;
  await vi.waitFor(() => expect(fetcher).toHaveBeenCalledOnce());
  await new Promise((resolve) => setTimeout(resolve, 0));
  wait(10000);
  expect(requestBody(fetcher, 0).text).toBe("A: Hi");
  expect(describe(phone.screen)).toContain("Hi hi!");
});

it("rejects unknown dialled numbers with unallocated-number release", () => {
  const { network } = setup();
  const control = { alerting: vi.fn(), connected: vi.fn(), released: vi.fn() };
  network.dial!({ number: "0299999837", emergency: false }, control);
  expect(control.released).toHaveBeenCalledWith(1);
  expect(control.alerting).not.toHaveBeenCalled();
  expect(control.connected).not.toHaveBeenCalled();
});
it("shows the stock network-failure screen for an unknown number, then standby", () => {
  const { phone, press, wait } = home();
  for (const digit of "0299999837") press(digit as PhoneKey);
  press("navi");
  wait(400);
  expect(describe(phone.screen)).toContain("Call 1, ended");
  wait(3000);
  expect(phone.screen.kind).toBe("standby");
});

const sent = { id: 4, sender: "visitor", text: "A: Hi", createdAt: Date.now() };
const received = { id: 5, sender: "owner", text: "Hello Bo!", createdAt: Date.now() };

it("sends only the new Nokia message to Lachlan's inbox and delivers his reply", async () => {
  const inbox = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ message: sent }))
    .mockResolvedValueOnce(Response.json({ messages: [sent, received] }));
  const chat = createConversation(inbox);
  const handset = home(chat);
  sendHi(handset, LACHLAN.number);
  await vi.waitFor(() => expect(chat.snapshot().messages).toEqual([sent, received]));
  expect(handset.fetcher).not.toHaveBeenCalled();
  expect(inbox.mock.calls.map(([url]) => (url instanceof URL ? url.pathname : url))).toEqual([
    "/api/visitor/session",
    "/api/visitor/messages",
    "/api/visitor/messages",
  ]);
  for (const [, options] of inbox.mock.calls) expect(options?.credentials).toBe("include");
  expect(requestBody(inbox, 1)).toEqual({ text: "A: Hi", clientId: expect.any(String) });
  handset.wait(10000);
  expect(describe(handset.phone.screen)).toContain("Hello Bo!");
});

it("fails without a saved receipt and reuses the request ID when retrying", async () => {
  const inbox = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response())
    .mockRejectedValueOnce(new Error("Lost acknowledgement"))
    .mockResolvedValueOnce(Response.json({ messages: [sent] }))
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(Response.json({ message: sent }))
    .mockResolvedValueOnce(Response.json({ messages: [sent] }));
  const network = createPortfolioNetwork({
    chat: createConversation(inbox),
    storage: createMemoryStorage(),
    simId: "test",
  });
  const sms = { number: LACHLAN.number, text: sent.text };
  expect(await network.send(sms)).toBe("failed");
  expect(await network.send(sms)).toBe("sent");
  expect(requestBody(inbox, 4)).toEqual(requestBody(inbox, 1));
});

it("fails when the browser refuses the chat cookie", async () => {
  const inbox = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response())
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  const network = createPortfolioNetwork({
    chat: createConversation(inbox),
    storage: createMemoryStorage(),
    simId: "test",
  });
  expect(await network.send({ number: LACHLAN.number, text: sent.text })).toBe("failed");
});

it("uses the current fetch for SMS when the SDK loads after the phone starts", async () => {
  const early = vi.fn(async () => new Response(null, { status: 503 }));
  const current = vi.fn(async () => Response.json({ reply: "Hello!" }));
  vi.stubGlobal("fetch", early);
  try {
    const network = createPortfolioNetwork({ storage: createMemoryStorage(), simId: "test" });
    vi.stubGlobal("fetch", current);
    expect(await network.send({ number, text: "Hi" })).toBe("sent");
    expect(current).toHaveBeenCalledOnce();
    expect(early).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllGlobals();
  }
});
