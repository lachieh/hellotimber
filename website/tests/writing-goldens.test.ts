import { describe, expect, it } from "vite-plus/test";
import {
  frameAt,
  GOLDEN_CHOICES,
  HELD_MS,
  msAtTrack,
  playbackOf,
  recordingDetail,
  segmentsOf,
  sourceMapOf,
  trackPosition,
} from "../src/writing/figures/goldens";

describe("the GoldenViewer's goldens", () => {
  it("each loads and plays as a timeline", async () => {
    for (const choice of GOLDEN_CHOICES) {
      const playback = playbackOf(await choice.load(), choice.id);
      expect(playback.golden.id).toBe(choice.id);
      expect(playback.frames.length).toBeGreaterThan(1);
      expect(playback.frames[0]!.startMs).toBe(0);
      // What its choice says about it before it loads.
      expect([playback.frames.length, playback.durationMs]).toEqual([
        choice.frames,
        choice.durationMs,
      ]);
      for (const [index, frame] of playback.frames.entries()) {
        expect(frame.pixels).toHaveLength(84 * 48);
        const next = playback.frames[index + 1];
        expect(next?.startMs ?? playback.durationMs).toBe(frame.startMs + frame.durationMs);
      }
    }
  });

  it("plays the boot's frames for as long as the real phone showed them", async () => {
    const boot = GOLDEN_CHOICES.find((choice) => choice.id === "boot/power-on")!;
    const playback = playbackOf(await boot.load(), boot.id);
    // From the golden's timeline: frame 3 (image c) 2410 ms after frame 0 starts, for 1684 ms; frame 0 with no lights.
    expect(frameAt(playback, 0)).toMatchObject({ frame: 0, image: "a", lit: false });
    expect(frameAt(playback, 2410 - 1)).toMatchObject({ frame: 2, image: "a" });
    expect(frameAt(playback, 2410)).toMatchObject({ frame: 3, image: "c" });
    expect(frameAt(playback, 2410 + 1683)).toMatchObject({ frame: 3, image: "c" });
    expect(frameAt(playback, 2410 + 1684)).toMatchObject({ frame: 4, lit: true });
    expect(frameAt(playback, 1e9).frame).toBe(11);
  });

  it("holds the frame a recording ended on for a while, not its whole lower bound", async () => {
    const snake = GOLDEN_CHOICES.find((choice) => choice.id === "game/snake/maze-1")!;
    const last = playbackOf(await snake.load(), snake.id).frames.at(-1)!;
    expect(last).toMatchObject({ held: true, recordedMs: 14805, durationMs: HELD_MS });
  });
});

describe("the GoldenViewer's timeline track", () => {
  it("gives every frame a segment, short ones a visible minimum, and maps time both ways", async () => {
    const boot = GOLDEN_CHOICES.find((choice) => choice.id === "boot/power-on")!;
    const playback = playbackOf(await boot.load(), boot.id);
    const segments = segmentsOf(playback, 0.02);
    expect(segments).toHaveLength(playback.frames.length);
    expect(segments.at(-1)!.left + segments.at(-1)!.width).toBeCloseTo(100);
    const narrowest = Math.min(...segments.map((segment) => segment.width));
    expect(narrowest).toBeGreaterThan(1.5);
    for (const [index, frame] of playback.frames.entries()) {
      expect(trackPosition(playback, segments, frame.startMs)).toBeCloseTo(segments[index]!.left);
      const middle = frame.startMs + frame.durationMs / 2;
      expect(msAtTrack(playback, segments, trackPosition(playback, segments, middle))).toBeCloseTo(
        middle,
      );
    }
    expect(msAtTrack(playback, segments, 100)).toBe(playback.durationMs);
  });
});

describe("the GoldenViewer's source", () => {
  it("knows each image's block and each frame's timeline row", async () => {
    const snake = GOLDEN_CHOICES.find((choice) => choice.id === "game/snake/pause-reenter")!;
    const map = sourceMapOf(await snake.load());
    // From the golden: "@image a" on line 10 (1-based) and its 48 rows; frame 7's row on line 369.
    expect(map.images.get("a")).toEqual({ start: 9, end: 9 + 48 });
    expect(map.lines[9]).toBe("@image a");
    expect(map.images.get("g")!.start).toBe(309);
    expect(map.timelineRows.get(0)).toBe(361);
    expect(map.timelineRows.get(7)).toBe(368);
    expect(map.lines[368]).toMatch(/^7\s+g\s/);
  });
});

describe("a recording's detail", () => {
  it("gives its frames and length in seconds", () => {
    expect(recordingDetail({ frames: 12, durationMs: 10105 })).toBe("12 frames · 10.1 s");
  });
});
