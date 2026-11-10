import { readFileSync } from "node:fs";
import { COMPOSER_LIMIT, parseTokens, toneMs, toneProgram } from "@hellotimber/nokia-os";
import { missingStockGlyphs } from "@hellotimber/nokia-kit/ui/resources";
import { Framebuffer } from "@hellotimber/phone-screen";
import { describe, expect, it } from "vite-plus/test";
import { CAST, cueAt, CUES, framing, SHOTS } from "../src/exp/scatman/cast";
import { lcdArt, paintComposer, paintCreature, paintFace } from "../src/exp/scatman/lcd";
import { planHash, PRE_ROLL_S, SYNC_CLICK_S } from "../src/exp/scatman/score/render";
import { RIFF_NOTATION, RIFF_NOTES, RIFF_S, RIFF_TEMPO } from "../src/exp/scatman/score/riff";
import {
  at,
  BAR_S,
  BEAT_S,
  DURATION_S,
  MIX,
  PARTS,
  PLAN,
  riffPlays,
  sectionAt,
  SOLOS,
} from "../src/exp/scatman/score/score";
import { Tracks } from "../src/exp/scatman/tracks";
import { songStart } from "../src/exp/scatman/transport";

describe("the riff", () => {
  const tokens = parseTokens(RIFF_NOTATION);

  it("is a tone the Composer holds", () => {
    expect(tokens).toHaveLength(36);
    expect(tokens.length).toBeLessThanOrEqual(COMPOSER_LIMIT);
  });

  it("sounds when and at the pitch the firmware's program does", () => {
    // The firmware's program for the tone: each note on the buzzer, then its gap.
    const sounded: { startMs: number; offMs: number; hz: number }[] = [];
    let ms = 0;
    for (const step of toneProgram({ tempo: RIFF_TEMPO, tokens }, 4).steps) {
      if (step.buzzer != null) {
        sounded.push({ startMs: ms, offMs: ms + step.ms, hz: step.buzzer.hz });
      }
      ms += step.ms;
    }
    expect(RIFF_NOTES.map(({ startMs, offMs, hz }) => ({ startMs, offMs, hz }))).toEqual(sounded);
    expect(RIFF_NOTES.at(-1)!.endMs).toBe(toneMs({ tempo: RIFF_TEMPO, tokens }));
  });

  it("sets the band's bar: 231 of the firmware's timer units, 134 BPM", () => {
    expect(BAR_S * 1000).toBeCloseTo(231 * 7.745, 6);
    expect(60 / BEAT_S).toBeCloseTo(134.15, 1);
    // Each of its four bars starts on the band's bar, to the firmware's whole millisecond.
    for (const bar of [0, 1, 2, 3]) {
      expect(Math.abs(RIFF_NOTES[bar * 9]!.startMs - bar * BAR_S * 1000)).toBeLessThanOrEqual(0.5);
    }
    expect(RIFF_S).toBeCloseTo(4 * BAR_S, 9);
  });

  it("rests through the trade and returns for the last hook", () => {
    const plays = riffPlays();
    expect(plays.some((n) => n.t >= at(16) && n.t < at(24))).toBe(false);
    expect(plays.at(-1)!.off).toBeLessThanOrEqual(at(32));
  });
});

describe("the score", () => {
  it("keeps every part inside the stems", () => {
    for (const part of PARTS) {
      const times =
        part.kind === "voice"
          ? part.phrases.flat().map((n) => n.t + n.dur)
          : part.kind === "beatbox"
            ? part.hits.map((h) => h.t + (h.len ?? 0))
            : part.events.map((e) => e.t);
      expect(Math.min(...times), part.id).toBeGreaterThanOrEqual(0);
      expect(Math.max(...times), part.id).toBeLessThan(DURATION_S);
    }
  });

  it("gives a singer one breath at a time", () => {
    for (const part of PARTS) {
      if (part.kind !== "voice") continue;
      const phrases = [...part.phrases].sort((a, b) => a[0]!.t - b[0]!.t);
      phrases.forEach((phrase, i) => {
        phrase.forEach((note, k) => {
          expect(note.dur, `${part.id} at ${note.t}`).toBeGreaterThan(0);
          if (k > 0) expect(note.t).toBeGreaterThan(phrase[k - 1]!.t);
        });
        const last = phrase.at(-1)!;
        const next = phrases[i + 1]?.[0];
        if (next !== undefined) {
          expect(last.t + last.dur, `${part.id} into ${next.t}`).toBeLessThanOrEqual(next.t);
        }
      });
    }
  });

  it("ends a hum before the same throat starts the next", () => {
    const bass = PARTS.find((p) => p.id === "bass");
    if (bass?.kind !== "beatbox") throw new Error("no bass");
    bass.hits.forEach((hit, i) => {
      const next = bass.hits[i + 1];
      if (next !== undefined) expect(hit.t + (hit.len ?? 0)).toBeLessThan(next.t);
    });
  });

  it("mixes every part and plays solos of parts that exist", () => {
    const ids = PARTS.map((p) => p.id);
    expect(Object.keys(MIX).sort()).toEqual([...ids].sort());
    for (const solo of Object.values(SOLOS)) {
      for (const id of solo.parts) expect(["phone", ...ids]).toContain(id);
      expect(solo.to).toBeGreaterThan(solo.from);
    }
  });

  it("names the section a time falls in", () => {
    expect(sectionAt(0).id).toBe("ring");
    expect(sectionAt(at(8)).id).toBe("hook1");
    expect(sectionAt(at(23, 3.9)).id).toBe("trade");
    expect(sectionAt(DURATION_S).id).toBe("tag");
  });
});

describe("the rendered audio", () => {
  const render = JSON.parse(
    readFileSync(new URL("../public/exp/scatman/render.json", import.meta.url), "utf8"),
  ) as {
    plan: string;
    master: number;
    parts: {
      id: string;
      notes: number;
      read: number;
      worstCents: number | null;
      onsets: Record<string, [number, number]>;
    }[];
  };

  it("was rendered from this score (rerun `vp run website#scatman-render` if not)", () => {
    expect(render.plan).toBe(planHash(JSON.stringify(PLAN)));
  });

  it("is in tune: every note that reads is within half a semitone, and nine in ten read", () => {
    const pitched = render.parts.filter((p) => p.notes > 0);
    expect(pitched.map((p) => p.id)).toEqual([
      "lead",
      "choir1",
      "choir2",
      "choir3",
      "bass",
      "gator",
      "seal",
      "bird",
    ]);
    for (const part of pitched) {
      expect(part.worstCents, part.id).toBeLessThanOrEqual(50);
      expect(part.read / part.notes, part.id).toBeGreaterThanOrEqual(0.9);
    }
  });

  it("is in time: every drum and hum starts within 20 ms of its beat", () => {
    for (const part of render.parts) {
      for (const [sound, [early, late]] of Object.entries(part.onsets)) {
        // The crash is measured from a quarter of its peak, which the hat before it reaches.
        if (sound === "kch") continue;
        expect(early, `${part.id} ${sound}`).toBeGreaterThanOrEqual(-20);
        expect(late, `${part.id} ${sound}`).toBeLessThanOrEqual(20);
      }
    }
  });
});

describe("the player", () => {
  it("finds the song's start from the click, whatever delay the decoder added", () => {
    const rate = 44100;
    for (const delay of [0, 0.0251]) {
      const samples = new Float32Array(rate);
      samples[Math.round((SYNC_CLICK_S + delay) * rate)] = 0.6;
      // The band is louder than the click, later.
      samples[Math.round(0.9 * rate)] = 1;
      expect(songStart(samples, rate)).toBeCloseTo(PRE_ROLL_S + delay, 4);
    }
  });

  it("reads a track between its frames", () => {
    const bytes = String.fromCharCode(0, 255, 51);
    const tracks = new Tracks({
      rate: 10,
      frames: 3,
      parts: { lead: { level: { min: -1, max: 1, data: btoa(bytes) } } },
    });
    expect(tracks.unit("lead", "level", 0.05)).toBeCloseTo(0.5);
    expect(tracks.value("lead", "level", 0.1)).toBeCloseTo(1);
    expect(tracks.value("lead", "level", 9)).toBeCloseTo(-0.6);
    expect(tracks.recentLevel("lead", 0.2, 0.15)).toBeCloseTo(1);
    expect(tracks.unit("nobody", "level", 0)).toBe(0);
  });
});

describe("the stage", () => {
  it("casts every part and the phone", () => {
    expect(CAST.map((p) => p.id).sort()).toEqual(["phone", ...PARTS.map((p) => p.id)].sort());
    expect(new Set(CAST.map((p) => p.position.join())).size).toBe(CAST.length);
  });

  it("spells every caption in the font it is drawn in", () => {
    for (const performer of CAST) {
      const font = performer.look.kind === "composer" ? "small" : "large";
      for (const cue of CUES.get(performer.id)!) {
        expect(missingStockGlyphs(cue.text, font), `${performer.id} "${cue.text}"`).toEqual([]);
      }
    }
  });

  it("finds what a performer is doing at a time", () => {
    expect(cueAt("phone", at(0) + 0.01)?.text).toBe("8c2");
    expect(cueAt("phone", at(18))).toBeUndefined();
    expect(cueAt("lead", at(4) + 0.05)?.text).toBe("Scat");
    expect(cueAt("drums", at(4) + 0.01)?.text).toBe("B");
    expect(cueAt("lead", 0)).toBeUndefined();
  });

  it("frames every shot on performers that exist", () => {
    for (const [bar, focus] of SHOTS) {
      for (const aspect of [16 / 9, 9 / 16]) {
        const shot = framing(focus, aspect);
        for (const value of [...shot.position, ...shot.target]) {
          expect(Number.isFinite(value), `bar ${bar}: ${focus}`).toBe(true);
        }
        expect(shot.position[2]).toBeGreaterThan(shot.target[2]);
      }
    }
    expect(SHOTS.map(([bar]) => bar)).toEqual(SHOTS.map(([bar]) => bar).sort((a, b) => a - b));
    expect(SHOTS.at(-1)![0] * BAR_S).toBeLessThan(DURATION_S);
  });
});

describe("the LCDs", () => {
  const ink = (paint: (fb: Framebuffer) => void) => {
    const fb = new Framebuffer();
    paint(fb);
    return lcdArt(fb).join("").replaceAll(".", "").length;
  };

  it("opens a mouth with the lips", () => {
    const face = (open: number) =>
      ink((fb) => paintFace(fb, { mouth: { open, round: 0 }, blink: false }));
    expect(face(1)).toBeGreaterThan(face(0.5));
    expect(face(0.5)).toBeGreaterThan(face(0));
  });

  it("purses a rounded mouth narrower", () => {
    const face = (round: number) =>
      ink((fb) => paintFace(fb, { mouth: { open: 0.6, round }, blink: false }));
    expect(face(1)).toBeLessThan(face(0));
  });

  it("sets the syllable under a singer", () => {
    const sung = (caption: string) =>
      ink((fb) => paintFace(fb, { mouth: { open: 0, round: 0 }, blink: false, caption }));
    expect(sung("bop")).toBeGreaterThan(sung(""));
  });

  it("moves every creature when it sounds", () => {
    for (const creature of ["alligator", "elephant", "seal", "songbird"] as const) {
      const art = (open: number) => {
        const fb = new Framebuffer();
        paintCreature(fb, creature, open);
        return lcdArt(fb).join("\n");
      };
      expect(art(1), creature).not.toBe(art(0));
    }
  });

  it("marks the Composer note that is sounding, and scrolls to it", () => {
    const shown = (index: number | undefined) => {
      const fb = new Framebuffer();
      paintComposer(fb, index);
      return lcdArt(fb).join("\n");
    };
    expect(shown(0)).not.toBe(shown(undefined));
    expect(shown(35)).not.toBe(shown(0));
    expect(ink((fb) => paintComposer(fb, 0))).toBeGreaterThan(
      ink((fb) => paintComposer(fb, undefined)),
    );
  });
});
