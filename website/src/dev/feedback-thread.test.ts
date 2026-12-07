import { expect, it } from "vite-plus/test";
import { feedbackMessage, feedbackThreadFrom } from "./feedback-thread";

it("reports to FEEDBACK_THREAD, else to the thread of the agent that started the server", () => {
  expect(feedbackThreadFrom({ FEEDBACK_THREAD: "a", T3CODE_THREAD_ID: "b" })).toEqual({
    thread: "a",
    cli: "t3",
  });
  expect(feedbackThreadFrom({ T3CODE_THREAD_ID: "b", T3CODE_CLI_PATH: "/bin/t3" })).toEqual({
    thread: "b",
    cli: "/bin/t3",
  });
});

it("stays quiet with no thread, or when told off", () => {
  expect(feedbackThreadFrom({})).toBeNull();
  expect(feedbackThreadFrom({ FEEDBACK_THREAD: "off", T3CODE_THREAD_ID: "b" })).toBeNull();
});

it("carries the inbox line verbatim", () => {
  const line = JSON.stringify({ comment: "Make this bigger", url: "/" });
  expect(feedbackMessage(line)).toContain(`\n${line}\n`);
});
