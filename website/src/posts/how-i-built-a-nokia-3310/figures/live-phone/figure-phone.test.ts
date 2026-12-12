import { englishT9 } from "@heywood.dev/nokia-kit/t9-english";
import { Framebuffer } from "@heywood.dev/phone-screen";
import { describe, expect, it } from "vite-plus/test";
import { createFigurePhone, pressFor } from "./figure-phone";
import { POSTS } from "../../../../features/writing/posts";
import {
  focusPath,
  machineTree,
  parseKeys,
  pathAndAncestors,
  replay,
  REPLAY_START,
} from "../state-machine/machine";

describe("the StateMachine's tree", () => {
  const source = [
    {
      number: "1",
      slug: "about",
      label: "About",
      children: [
        {
          number: "1-1",
          slug: "tambo",
          label: "tambo",
          children: [{ number: "1-1-1", slug: "x", label: "X" }],
        },
      ],
    },
    { number: "2", slug: "call-register", label: "Call\nregister" },
  ];

  it("is the firmware's tree as phone paths, cut to a depth", () => {
    const tree = machineTree(source, 2);
    expect(tree.map((n) => [n.path, n.label, n.number])).toEqual([
      ["menu/about", "About", "1"],
      ["menu/call-register", "Call register", "2"],
    ]);
    expect(tree[0]!.children.map((n) => n.path)).toEqual(["menu/about/tambo"]);
    expect(tree[0]!.children[0]!.children).toEqual([]);
  });

  it("follows a real phone: standby, the carousel's item, a list's selected row, a screen", () => {
    const figure = createFigurePhone({ firmware: "home" });
    const tree = figure.tree(2);
    const focus = () => focusPath(figure.phone, tree);
    expect(focus()).toBe("standby");
    pressFor(figure, "navi", 100);
    expect(focus()).toBe("menu/about");
    pressFor(figure, "navi", 100);
    expect(focus()).toBe("menu/about/bio");
    pressFor(figure, "down", 100);
    expect(focus()).toBe("menu/about/tambo");
    pressFor(figure, "down", 100);
    expect(focus()).toBe("menu/about/cosmonic");
    pressFor(figure, "navi", 100);
    expect(figure.phone.path).toBe("menu/about/cosmonic");
    expect(focus()).toBe("menu/about/cosmonic");
  });

  it("marks a path and the states above it", () => {
    expect(pathAndAncestors("menu/about/tambo")).toEqual([
      "menu",
      "menu/about",
      "menu/about/tambo",
    ]);
  });
});

describe("figure phones", () => {
  it("open at their start path, switched on, and paint the real LCD", () => {
    const figure = createFigurePhone({ firmware: "home", start: "menu/writing" });
    expect(figure.phone.path).toBe("menu/writing");
    expect(figure.describe()).toContain(POSTS[0]!.row);
    const fb = new Framebuffer(84, 48);
    figure.paint(fb, figure.phone.screen);
    expect(fb.pixels.some((p) => p === 1)).toBe(true);
  });

  it("type with T9 on the stock firmware, as the post's replay does", () => {
    const figure = createFigurePhone({
      firmware: "stock",
      start: "menu/messages/write",
      english: englishT9,
    });
    for (const step of parseKeys("4 3 5 5 6 0 9 6 7 5 3")) {
      if ("key" in step) pressFor(figure, step.key, step.holdMs);
    }
    expect(figure.describe()).toContain("Hello world");
  });
});

describe("KeyReplay", () => {
  it("parses a sequence, with long holds", () => {
    expect(parseKeys(" navi down  c:long ")).toEqual([
      { key: "navi", holdMs: 120 },
      { key: "down", holdMs: 120 },
      { key: "c", holdMs: 1200 },
    ]);
    expect(() => parseKeys("navi enter")).toThrow('"enter" isn\'t a phone key.');
    expect(() => parseKeys("c:short")).toThrow('only ":long" holds');
    expect(parseKeys("5 wait 5 wait:2000")).toEqual([
      { key: "5", holdMs: 120 },
      { waitMs: 1600 },
      { key: "5", holdMs: 120 },
      { waitMs: 2000 },
    ]);
    expect(() => parseKeys("wait:soon")).toThrow('a wait is "wait" or "wait:<ms>"');
  });

  it("plays, pauses, steps and stops by itself at the end", () => {
    let state = replay(REPLAY_START, "play", 2);
    expect(state).toEqual({ next: 0, playing: true });
    state = replay(state, "step", 2);
    expect(state).toEqual({ next: 1, playing: true });
    state = replay(replay(state, "pause", 2), "step", 2);
    expect(state).toEqual({ next: 2, playing: false });
    expect(replay(state, "step", 2)).toEqual({ next: 2, playing: false });
    expect(replay(state, "play", 2)).toEqual({ next: 0, playing: true });
    expect(replay(state, "reset", 2)).toEqual(REPLAY_START);
    expect(replay(replay(REPLAY_START, "play", 1), "step", 1)).toEqual({ next: 1, playing: false });
  });
});
