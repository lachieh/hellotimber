import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { bopping, CAST, cueAt, layout, SHOTS, shownAt } from "../src/exp/scatman-chimera/cast";
import { Tracks } from "../src/exp/scatman-chimera/data";
import { planHash } from "../src/exp/scatman-chimera/plan";
import {
  at,
  BAR_S,
  BPM,
  DURATION_S,
  MIX,
  PARTS,
  PLAN,
  ROLL_CALL,
  sectionAt,
  SECTIONS,
  SOLOS,
} from "../src/exp/scatman-chimera/score";
import { TeleTrack } from "../src/exp/scatman-chimera/tele";
import type { TeleFile } from "../src/exp/scatman-chimera/tele";

const file = (name: string) =>
  readFileSync(new URL(`../public/exp/scatman-chimera/${name}`, import.meta.url), "utf8");

/** When each part sounds: its notes' or hits' starts. */
function starts(id: string): number[] {
  const part = PARTS.find((p) => p.id === id)!;
  return part.kind === "voice" ? part.phrases.flat().map((n) => n.t) : part.hits.map((h) => h.t);
}

describe("the score", () => {
  it("runs at the record's tempo, section after section", () => {
    expect(BPM).toBe(136);
    let bar = 0;
    for (const section of SECTIONS) {
      expect(section.bar).toBe(bar);
      bar += section.bars;
    }
    expect(DURATION_S).toBeCloseTo(at(bar) + 1);
    expect(sectionAt(0).id).toBe("call");
    expect(sectionAt(at(17)).id).toBe("anatomy");
    expect(sectionAt(DURATION_S).id).toBe("tag");
  });

  it("keeps every part inside the stems", () => {
    for (const part of PARTS) {
      const ends =
        part.kind === "voice"
          ? part.phrases.flat().map((n) => n.t + n.dur)
          : part.hits.map((h) => h.t + (h.len ?? 0));
      expect(Math.min(...starts(part.id)), part.id).toBeGreaterThanOrEqual(0);
      expect(Math.max(...ends), part.id).toBeLessThan(DURATION_S);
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

  it("answers every part the roll call names, in the second half of its bar", () => {
    const section = SECTIONS.find((s) => s.id === "anatomy")!;
    ROLL_CALL.forEach(([, word], i) => {
      const [from, to] = [at(section.bar + i, 2), at(section.bar + i, 4)];
      const answering = PARTS.filter(
        (p) => p.id !== "lead" && p.id !== "drums" && starts(p.id).some((t) => t >= from && t < to),
      );
      expect(answering.length, word).toBeGreaterThan(0);
    });
  });

  it("mixes every part and plays solos of parts that exist", () => {
    const ids = PARTS.map((p) => p.id);
    expect(Object.keys(MIX).sort()).toEqual([...ids].sort());
    for (const solo of Object.values(SOLOS)) {
      for (const id of solo.parts) expect(ids).toContain(id);
      expect(solo.to).toBeGreaterThan(solo.from);
    }
  });
});

describe("the rendered audio", () => {
  const render = JSON.parse(file("render.json")) as {
    plan: string;
    parts: {
      id: string;
      notes: number;
      inTune: number;
      onsets: Record<string, [number, number]>;
    }[];
  };

  it("was rendered from this score (rerun `vp run website#scatman-chimera-render` if not)", () => {
    expect(render.plan).toBe(planHash(JSON.stringify(PLAN)));
  });

  it("is in tune: nine notes in ten of every pitched part are within half a semitone", () => {
    const pitched = render.parts.filter((p) => p.notes > 0);
    expect(pitched.map((p) => p.id)).toEqual([
      "lead",
      "riff",
      "choir1",
      "choir2",
      "choir3",
      "bass",
    ]);
    for (const part of pitched) {
      expect(part.inTune / part.notes, part.id).toBeGreaterThanOrEqual(0.9);
    }
  });

  it("is in time: every drum, click, pop and hum starts within 20 ms of its beat", () => {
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

describe("the telemetry", () => {
  it("is there for every singer, a frame for every thirtieth of a second", () => {
    const tele = JSON.parse(file("tele.json")) as TeleFile;
    expect(tele.rate).toBe(30);
    expect(tele.frames).toBe(Math.ceil(Math.ceil(DURATION_S * 60) / 2));
    for (const performer of CAST) {
      const part = tele.parts[performer.id]!;
      const values = 17 + tele.scalars.length + 3 * (part.nPh + part.nOr) + tele.scope;
      expect(part.min, performer.id).toHaveLength(values);
      expect(atob(part.data).length, performer.id).toBe(values * tele.frames);
    }
  });

  it("replays a frame as the engine's message, the articulators eased between frames", () => {
    // One section each of pharynx and mouth, a two-point scope, two frames a second apart.
    const scalars = [
      "f0",
      "voicing",
      "pLung",
      "outRms",
      "noiseLog",
      "noiseNode",
      "gate",
      "velumPort",
      "phLen",
      "orLen",
    ];
    const values = 17 + scalars.length + 3 * 2 + 2;
    const filled = (byte: number) => Array.from({ length: values }, () => byte);
    const frames = [filled(0), filled(255)];
    const tele: TeleFile = {
      rate: 1,
      frames: 2,
      scalars,
      scope: 2,
      parts: {
        lead: {
          nPh: 1,
          nOr: 1,
          min: filled(0),
          max: filled(2),
          data: btoa(String.fromCharCode(...frames.flat())),
        },
      },
    };
    const track = new TeleTrack(tele, "lead", "female");
    const early = track.message(0.25, 3);
    expect(early.t.artic).toHaveLength(17);
    expect(early.t.artic[0]).toBeCloseTo(0.5);
    expect(early.t.f0).toBe(0);
    expect(early.beatStep).toBe(3);
    expect(early.body).toEqual({ female: 1, child: 0 });
    const late = track.message(0.75, -1);
    expect(late.t.f0).toBe(2);
    // Pressure is stored as its square root, the noise level as log10(1 + level).
    expect([...late.t.pressureRms]).toEqual([4, 4]);
    expect(late.t.noiseLevel).toBeCloseTo(99);
    expect(late.t.noiseNode).toBe(2);
    expect(late.t.phAreas).toHaveLength(1);
    expect(late.t.flow).toHaveLength(2);
    expect(late.t.glottalArea).toHaveLength(2);
    expect(() => new TeleTrack(tele, "nobody", "male")).toThrow("No telemetry");
  });
});

describe("the display", () => {
  it("casts every part", () => {
    expect(CAST.map((p) => p.id).sort()).toEqual(PARTS.map((p) => p.id).sort());
    for (const performer of CAST) {
      const part = PARTS.find((p) => p.id === performer.id)!;
      expect(performer.body, performer.id).toBe(part.body);
    }
  });

  it("finds what a singer is singing at a time", () => {
    expect(cueAt("lead", at(0, 2) + 0.05)?.text).toBe("Scat");
    expect(cueAt("lead", at(17) + 0.05)?.text).toBe("lungs");
    expect(cueAt("drums", at(1) + 0.01)?.text).toBe("B");
    expect(cueAt("bass", at(1) + 0.05)?.text).toBe("mm");
    expect(cueAt("lead", 0)).toBeUndefined();
  });

  it("lets a head bop only while the band keeps a beat for it", () => {
    // The riff, the hooks and the trade.
    for (const bar of [1, 8, 9, 16, 25, 31, 33, 40])
      expect(bopping(at(bar, 2)), `bar ${bar}`).toBe(true);
    // Before the song, the a cappella call, the roll call while the lead speaks, the break, the
    // tag and after it.
    expect(bopping(0)).toBe(false);
    for (const bar of [0, 17, 20, 24, 32, 41, 42]) {
      expect(bopping(at(bar, 2)), `bar ${bar}`).toBe(false);
    }
    expect(bopping(at(32) - 0.01)).toBe(true);
    expect(bopping(DURATION_S)).toBe(false);
  });

  it("shows performers that exist, from the first bar to the last", () => {
    const ids = CAST.map((p) => p.id);
    expect(SHOTS[0]![0]).toBe(0);
    expect(SHOTS.map(([bar]) => bar)).toEqual(SHOTS.map(([bar]) => bar).sort((a, b) => a - b));
    expect(SHOTS.at(-1)![0] * BAR_S).toBeLessThan(DURATION_S);
    for (const [bar, shot] of SHOTS) {
      expect(shot.length, `bar ${bar}`).toBeGreaterThan(0);
      for (const id of shot) expect(ids, `bar ${bar}`).toContain(id);
    }
    expect(shownAt(0)).toEqual(ids);
    expect(shownAt(at(0, 1))).toEqual(["lead"]);
    expect(shownAt(DURATION_S)).toEqual(ids);
  });

  it("lays the heads out inside the display without overlap", () => {
    const ids = CAST.map((p) => p.id);
    for (const aspect of [16 / 9, 4 / 3, 9 / 16]) {
      for (let count = 1; count <= ids.length; count++) {
        const cells = layout(ids.slice(0, count), aspect);
        expect(cells).toHaveLength(count);
        cells.forEach((cell, i) => {
          expect(cell.x).toBeGreaterThanOrEqual(-1e-9);
          expect(cell.x + cell.width).toBeLessThanOrEqual(1 + 1e-9);
          expect(cell.y + cell.height).toBeLessThanOrEqual(1 + 1e-9);
          for (const other of cells.slice(i + 1)) {
            const apart =
              other.x >= cell.x + cell.width - 1e-9 ||
              cell.x >= other.x + other.width - 1e-9 ||
              other.y >= cell.y + cell.height - 1e-9;
            expect(apart, `${count} heads at ${aspect}`).toBe(true);
          }
        });
      }
    }
    expect(layout(ids.slice(0, 4), 16 / 9).every((cell) => cell.y === 0)).toBe(true);
    expect(new Set(layout(ids, 16 / 9).map((cell) => cell.y)).size).toBe(2);
    expect(layout(ids, 16 / 9).filter((cell) => cell.y === 0)).toHaveLength(4);
  });

  it("stacks the heads on a tall display, two across at most", () => {
    const ids = CAST.map((p) => p.id);
    const reel = 9 / 16;
    const rows = (count: number) => {
      const cells = layout(ids.slice(0, count), reel);
      return [...new Set(cells.map((cell) => cell.y))].map(
        (y) => cells.filter((cell) => cell.y === y).length,
      );
    };
    expect(rows(1)).toEqual([1]);
    expect(rows(2)).toEqual([1, 1]);
    expect(rows(3)).toEqual([2, 1]);
    expect(rows(4)).toEqual([2, 2]);
    expect(rows(8)).toEqual([2, 2, 2, 2]);
    // In a reel's frame, less the bands its own interface covers, eight are larger three across.
    const cells = layout(ids, 1080 / 1480);
    expect([...new Set(cells.map((cell) => cell.y))]).toHaveLength(3);
    expect(cells.filter((cell) => cell.y === 0)).toHaveLength(3);
    // A row with one head in it stands in the middle.
    const [, , third] = layout(ids.slice(0, 3), reel);
    expect(third!.x + third!.width / 2).toBeCloseTo(0.5);
  });

  it("reads how loud a singer is", () => {
    const tracks = new Tracks({
      rate: 10,
      frames: 3,
      parts: { lead: { level: { min: 0, max: 1, data: btoa(String.fromCharCode(0, 255, 51)) } } },
    });
    expect(tracks.unit("lead", "level", 0.05)).toBeCloseTo(0.5);
    expect(tracks.recentLevel("lead", 0.2, 0.15)).toBeCloseTo(1);
    expect(tracks.unit("nobody", "level", 0)).toBe(0);
  });
});
