// The goldens GoldenViewer offers, and how a golden plays: its timeline as frames on one clock.
import { findGoldenImage, parseGolden, type Golden } from "@heywood.dev/nokia-os/golden-format";

export interface GoldenChoice {
  readonly id: string;
  readonly label: string;
  /** Its playback's frames and length, shown before it loads (a test checks them). */
  readonly frames: number;
  readonly durationMs: number;
  /** The golden's text, loaded only when it's picked (each is its own chunk). */
  readonly load: () => Promise<string>;
}

const text = (module: Promise<{ default: string }>) => module.then((loaded) => loaded.default);

export const GOLDEN_CHOICES: readonly GoldenChoice[] = [
  {
    id: "game/snake/pause-reenter",
    label: "Snake loading",
    frames: 8,
    durationMs: 4181,
    load: () => text(import("@heywood.dev/nokia-os/goldens/game/snake/pause-reenter.lcd.txt?raw")),
  },
  {
    id: "game/snake/maze-1",
    label: "Snake gameplay",
    frames: 20,
    durationMs: 11735,
    load: () => text(import("@heywood.dev/nokia-os/goldens/game/snake/maze-1.lcd.txt?raw")),
  },
  {
    id: "boot/power-on",
    label: "Boot animation",
    frames: 12,
    durationMs: 10105,
    load: () => text(import("@heywood.dev/nokia-os/goldens/boot/power-on.lcd.txt?raw")),
  },
  {
    id: "calls/dial-call",
    label: "Making a call",
    frames: 11,
    durationMs: 4470,
    load: () => text(import("@heywood.dev/nokia-os/goldens/calls/dial-call.lcd.txt?raw")),
  },
];

/** "12 frames · 10.1 s": a recording's size, for its choice. */
export function recordingDetail({
  frames,
  durationMs,
}: Pick<GoldenChoice, "frames" | "durationMs">) {
  return `${frames} frames · ${(durationMs / 1000).toFixed(1)} s`;
}

/**
 * The last frame of a recording that stopped while it was showing (`5359+`) lasted at least that
 * long. Playing all of it would hold a still screen for up to 15 s, so it plays for this long.
 */
export const HELD_MS = 1500;

/** A still golden (no timeline) shows each image for this long. */
const STILL_MS = 1000;

export interface PlaybackFrame {
  readonly frame: number;
  readonly image: string;
  /** What the LCD showed: the image, inverted or blanked as the timeline's `lcd` says. */
  readonly pixels: Uint8Array;
  /** On the playback clock, from 0. */
  readonly startMs: number;
  readonly durationMs: number;
  /** The recording's own timing of this frame, as the golden gives it. */
  readonly recordedMs: number;
  /** The recording ended during this frame, so it lasted at least `recordedMs`. */
  readonly held: boolean;
  readonly lit: boolean;
}

export interface Playback {
  readonly golden: Golden;
  readonly frames: readonly PlaybackFrame[];
  readonly durationMs: number;
}

function shown(pixels: Uint8Array, lcd: "normal" | "inverse" | "blank"): Uint8Array {
  if (lcd === "normal") return pixels;
  if (lcd === "blank") return new Uint8Array(pixels.length);
  return pixels.map((pixel) => 1 - pixel);
}

export function playbackOf(source: string, file: string): Playback {
  const golden = parseGolden(source, file);
  const rows =
    golden.timeline ??
    golden.images.map((image, frame) => ({
      frame,
      image: image.name,
      durationMs: STILL_MS,
      lowerBound: false,
      lcd: "normal" as const,
      leds: 0,
    }));
  let startMs = 0;
  const frames = rows.map((row): PlaybackFrame => {
    const durationMs = row.lowerBound ? Math.min(row.durationMs, HELD_MS) : row.durationMs;
    const frame: PlaybackFrame = {
      frame: row.frame,
      image: row.image,
      pixels: shown(findGoldenImage(golden, row.image).pixels, row.lcd),
      startMs,
      durationMs,
      recordedMs: row.durationMs,
      held: row.lowerBound,
      lit: row.leds > 0,
    };
    startMs += durationMs;
    return frame;
  });
  return { golden, frames, durationMs: startMs };
}

/** The frame showing `ms` into the playback (the last one from its end on). */
export function frameAt(playback: Playback, ms: number): PlaybackFrame {
  const { frames } = playback;
  let low = 0;
  let high = frames.length - 1;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (frames[mid]!.startMs <= ms) low = mid;
    else high = mid - 1;
  }
  return frames[low]!;
}

/** A frame's segment on the timeline track, in percent of its width. */
export interface Segment {
  readonly left: number;
  readonly width: number;
}

/**
 * Each frame's segment on the track: its share of the playback, but never under `minShare`, so a
 * frame shown for a few milliseconds is still there to see and to click.
 */
export function segmentsOf(playback: Playback, minShare = 0.02): Segment[] {
  const shares = playback.frames.map((frame) =>
    Math.max(frame.durationMs / Math.max(1, playback.durationMs), minShare),
  );
  const total = shares.reduce((sum, share) => sum + share, 0);
  let left = 0;
  return shares.map((share) => {
    const segment = { left, width: (share / total) * 100 };
    left += segment.width;
    return segment;
  });
}

/** Where `ms` falls on the track, in percent: through its frame's segment at the frame's pace. */
export function trackPosition(
  playback: Playback,
  segments: readonly Segment[],
  ms: number,
): number {
  const frame = frameAt(playback, ms);
  const index = playback.frames.indexOf(frame);
  const segment = segments[index]!;
  const into = Math.min(1, Math.max(0, (ms - frame.startMs) / Math.max(1, frame.durationMs)));
  return segment.left + into * segment.width;
}

/** The playback time at a point on the track (percent): the inverse of `trackPosition`. */
export function msAtTrack(
  playback: Playback,
  segments: readonly Segment[],
  percent: number,
): number {
  const at = Math.min(100, Math.max(0, percent));
  let index = 0;
  while (index + 1 < segments.length && segments[index + 1]!.left <= at) index++;
  const segment = segments[index]!;
  const frame = playback.frames[index]!;
  const into = Math.min(1, (at - segment.left) / Math.max(1e-9, segment.width));
  return Math.min(playback.durationMs, frame.startMs + into * frame.durationMs);
}

/** A golden's text by line, with where each image's block and each frame's timeline row are. */
export interface SourceMap {
  readonly lines: readonly string[];
  /** An image's `@image` line through its last row (inclusive), by image name. */
  readonly images: ReadonlyMap<string, { readonly start: number; readonly end: number }>;
  /** The `@timeline` row of each frame, by frame number. */
  readonly timelineRows: ReadonlyMap<number, number>;
}

export function sourceMapOf(source: string): SourceMap {
  const lines = source.replace(/\n$/, "").split("\n");
  const images = new Map<string, { start: number; end: number }>();
  const timelineRows = new Map<number, number>();
  let inTimeline = false;
  for (const [index, line] of lines.entries()) {
    const image = /^@image (\S+)/.exec(line);
    if (image !== null) {
      let end = index;
      while (/^[#.]+$/.test(lines[end + 1] ?? "")) end++;
      images.set(image[1]!, { start: index, end });
      inTimeline = false;
      continue;
    }
    if (line.startsWith("@")) inTimeline = line.startsWith("@timeline");
    const row = inTimeline ? /^(\d+)\s/.exec(line) : null;
    if (row !== null) timelineRows.set(Number(row[1]), index);
  }
  return { lines, images, timelineRows };
}
