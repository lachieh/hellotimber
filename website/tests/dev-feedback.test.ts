import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";
import { shortSource } from "../src/dev/feedback";
import { recordFeedback } from "../src/dev/feedback-inbox";

describe("the dev feedback inbox", () => {
  it("appends each note as one stamped JSON line, making the folder if it has to", async () => {
    const inbox = join(await mkdtemp(join(tmpdir(), "feedback-")), ".feedback", "inbox.jsonl");
    const at = new Date("2026-11-12T01:00:00Z");
    const note = { comment: "Too tight", url: "http://localhost:3000/", element: null };
    expect(await recordFeedback(JSON.stringify(note), inbox, at)).toMatchObject({ ok: true });
    await recordFeedback(JSON.stringify({ ...note, comment: "Second" }), inbox, at);
    const lines = (await readFile(inbox, "utf8"))
      .trimEnd()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(lines).toEqual([
      { receivedAt: "2026-11-12T01:00:00.000Z", ...note },
      { receivedAt: "2026-11-12T01:00:00.000Z", ...note, comment: "Second" },
    ]);
  });

  it("refuses what isn't a note", async () => {
    const inbox = join(await mkdtemp(join(tmpdir(), "feedback-")), "inbox.jsonl");
    const at = new Date();
    expect(await recordFeedback("{", inbox, at)).toEqual({
      ok: false,
      error: "The body isn't JSON.",
    });
    expect(await recordFeedback(JSON.stringify({ comment: " ", url: "/" }), inbox, at)).toEqual({
      ok: false,
      error: "A note needs a comment and a url.",
    });
  });

  it("labels a source by its file and line", () => {
    expect(shortSource("/src/home/Home.tsx:77:11")).toBe("Home.tsx:77");
  });
});
