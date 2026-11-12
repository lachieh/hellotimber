import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import {
  BILLING,
  bopping,
  CAST,
  cueAt,
  GROUPS,
  headsAt,
  layout,
  SHOTS,
  shownAt,
} from "../src/exp/scatman-chimera/cast";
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
import {
  cutAt,
  FOLLOW,
  LAYOUTS,
  lookOf,
  shotAt as wallShotAt,
  SHOTS as WALL_SHOTS,
  singersIn,
  WALLS,
} from "../src/exp/scatman-chimera/storyboard";
import { TeleTrack } from "../src/exp/scatman-chimera/tele";
import type { TeleFile } from "../src/exp/scatman-chimera/tele";

const file = (name: string) =>
  readFileSync(new URL(`../public/exp/scatman-chimera/${name}`, import.meta.url), "utf8");

/** The bar a section starts on. */
const barOf = (id: string) => SECTIONS.find((section) => section.id === id)!.bar;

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
    expect(sectionAt(0).id).toBe("intro");
    expect(sectionAt(at(barOf("call"))).id).toBe("call");
    expect(sectionAt(at(barOf("anatomy"))).id).toBe("anatomy");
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

  it("opens on the lead alone: three bars of fast scat in one breath, then the title", () => {
    const before = at(barOf("riff"));
    for (const part of PARTS) {
      if (part.id === "lead") continue;
      expect(
        starts(part.id).filter((t) => t < before - 0.01),
        part.id,
      ).toEqual([]);
    }
    const lead = PARTS.find((p) => p.id === "lead")!;
    if (lead.kind !== "voice") throw new Error("the lead sings");
    const [scat, title] = [...lead.phrases].sort((x, y) => x[0]!.t - y[0]!.t);
    // The record's opening: ten syllables a second, from G4 down to a spoken F2.
    expect(scat![0]!.t - at(0)).toBeLessThan(0.2);
    expect(scat![0]!.text).toBe("skap");
    expect(scat!.at(-1)!.t + scat!.at(-1)!.dur).toBeCloseTo(at(barOf("call")));
    expect(scat!.length / (3 * BAR_S)).toBeGreaterThanOrEqual(10);
    expect(scat![0]!.midi).toBe(67);
    expect(scat!.at(-1)!.midi).toBe(41);
    scat!.forEach((note, i) => {
      // It only ever falls, but for a step back up to a neighbouring note.
      if (i > 0) expect(note.midi - scat![i - 1]!.midi, note.text).toBeLessThanOrEqual(2);
    });
    // Then the title in the bar before the band, an octave above where the lead sings it later.
    expect(title!.map((note) => note.text)).toEqual(["I'm", "the", "Scat", "man"]);
    expect(title!.map((note) => note.midi)).toEqual([64, 65, 68, 65]);
    expect(title![0]!.t).toBeGreaterThan(at(barOf("call")));
    expect(title!.at(-1)!.t + title!.at(-1)!.dur).toBeCloseTo(before);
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

  it("has a stem for every part, as long as the song, for the page to play together", () => {
    for (const part of PARTS) {
      const stem = new URL(`../public/exp/scatman-chimera/stems/${part.id}.mp3`, import.meta.url);
      // 96 kbit/s, mono: 12 kB a second.
      expect(statSync(stem).size / 12000, part.id).toBeCloseTo(DURATION_S, 0);
    }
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
    expect(cueAt("lead", at(0) + 0.15)?.text).toBe("skap");
    expect(cueAt("lead", at(barOf("call"), 2.2))?.text).toBe("Scat");
    expect(cueAt("lead", at(barOf("anatomy")) + 0.05)?.text).toBe("lungs");
    expect(cueAt("drums", at(barOf("riff")) + 0.01)?.text).toBe("B");
    expect(cueAt("bass", at(barOf("riff")) + 0.05)?.text).toBe("mm");
    expect(cueAt("lead", 0)).toBeUndefined();
  });

  it("lets a head bop only while the band keeps a beat for it", () => {
    // The riff, the hooks and the trade.
    const riff = barOf("riff");
    for (const at_ of [
      riff,
      riff + 7,
      riff + 8,
      riff + 15,
      riff + 24,
      riff + 30,
      riff + 32,
      riff + 39,
    ]) {
      expect(bopping(at(at_, 2)), `bar ${at_}`).toBe(true);
    }
    // Before the song, the a cappella call, the roll call while the lead speaks, the break, the
    // tag and after it.
    expect(bopping(0)).toBe(false);
    const still = [
      0,
      3,
      barOf("call"),
      riff + 16,
      riff + 19,
      riff + 23,
      riff + 31,
      riff + 40,
      riff + 41,
    ];
    for (const at_ of still) expect(bopping(at(at_, 2)), `bar ${at_}`).toBe(false);
    expect(bopping(at(riff + 31) - 0.01)).toBe(true);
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
    expect(shownAt(at(barOf("call"), 1))).toEqual(["lead"]);
    expect(shownAt(at(barOf("riff"), 1))).toEqual(ids);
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

describe("what a listener asks of the display", () => {
  it("bills every performer once", () => {
    expect([...BILLING].sort()).toEqual(CAST.map((p) => p.id).sort());
  });

  it("offers the heads in the numbers the shot list shows them in", () => {
    const counts = new Set(SHOTS.map(([, ids]) => ids.length));
    const rising = (a: number, b: number) => a - b;
    expect(GROUPS.map((group) => group.count).sort(rising)).toEqual([...counts].sort(rising));
  });

  it("holds the heads on a layout, and leaves out whoever is switched off", () => {
    const later = at(20, 1);
    expect(headsAt(later, FOLLOW, BILLING)).toEqual(shownAt(later));
    expect(headsAt(later, FOLLOW, ["hats", "bass"])).toEqual(["hats"]);
    expect(headsAt(later, "1", BILLING)).toEqual(["lead"]);
    expect(headsAt(later, "3", BILLING)).toEqual(["riff", "lead", "drums"]);
    expect(headsAt(later, "3", ["riff", "bass"])).toEqual(["riff", "bass"]);
    expect(headsAt(later, "everyone", BILLING)).toEqual(CAST.map((p) => p.id));
  });

  it("follows the wall's storyboard without the singers switched off", () => {
    const t = at(barOf("riff"), 1);
    const cut = cutAt(t, FOLLOW);
    expect(cut).toBe(wallShotAt(t).index);
    expect(lookOf(cut, BILLING)).toEqual({
      wall: WALL_SHOTS[cut]!.wall,
      plate: WALL_SHOTS[cut]!.plate,
      insets: WALL_SHOTS[cut]!.insets,
    });
    const quiet = lookOf(cut, ["riff", "bass"]);
    expect(singersIn(quiet).sort()).toEqual(["bass", "riff"]);
    // Their panels are still there, bare.
    expect(Object.keys(quiet.insets)).toEqual(Object.keys(WALL_SHOTS[cut]!.insets));
  });

  it("holds the wall on each layout, with as many singers as it seats", () => {
    expect(new Set(LAYOUTS.map((layout) => layout.id)).size).toBe(LAYOUTS.length);
    for (const held of LAYOUTS) {
      const cut = cutAt(at(5), held.id);
      expect(cut, held.id).toBeGreaterThanOrEqual(WALL_SHOTS.length);
      const look = lookOf(cut, BILLING);
      expect(singersIn(look).sort(), held.id).toEqual(BILLING.slice(0, held.seats).sort());
      const panels = WALLS[look.wall].map((panel) => panel.id);
      for (const id of Object.keys(look.insets)) expect(panels, held.id).toContain(id);
      // With one singer on, every layout is that singer; with none, a bare wall.
      expect(singersIn(lookOf(cut, ["bass"])), held.id).toEqual(["bass"]);
      expect(singersIn(lookOf(cut, [])), held.id).toEqual([]);
    }
  });
});

describe("the wall", () => {
  const ids = CAST.map((p) => p.id);

  it("cuts on the storyboard's bars, from the song's first", () => {
    expect(WALL_SHOTS[0]!.bar).toBe(0);
    WALL_SHOTS.forEach((shot, i) => {
      if (i > 0) expect(shot.bar).toBeGreaterThan(WALL_SHOTS[i - 1]!.bar);
      expect(wallShotAt(at(shot.bar) + 0.01).index).toBe(i);
    });
    expect(wallShotAt(0).index).toBe(0);
    expect(wallShotAt(DURATION_S).index).toBe(WALL_SHOTS.length - 1);
  });

  it("shows singers of the band in panels of its wall", () => {
    for (const shot of WALL_SHOTS) {
      const panels = WALLS[shot.wall].map((panel) => panel.id);
      expect(new Set(panels).size).toBe(panels.length);
      for (const id of Object.keys(shot.insets)) expect(panels, `bar ${shot.bar}`).toContain(id);
      const shown = singersIn(shot);
      expect(shown.length, `bar ${shot.bar}`).toBeGreaterThan(0);
      for (const id of shown) expect(ids).toContain(id);
      for (const view of [...shot.plate, ...Object.values(shot.insets)]) {
        if (view !== null) expect(view.span).toBeGreaterThan(0);
      }
    }
  });

  it("covers the display with every wall", () => {
    for (const panels of Object.values(WALLS)) {
      for (const panel of panels) {
        expect(panel.x).toBeGreaterThanOrEqual(0);
        expect(panel.y).toBeGreaterThanOrEqual(0);
        expect(panel.x + panel.w).toBeLessThanOrEqual(1.0001);
        expect(panel.y + panel.h).toBeLessThanOrEqual(1.0001);
      }
      // A point anywhere on the display is on a panel in front of the back one.
      for (let x = 0.01; x < 1; x += 0.02) {
        for (let y = 0.01; y < 1; y += 0.02) {
          const on = panels.filter(
            (p) => p.id !== "back" && x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h,
          );
          expect(on.length, `${x.toFixed(2)}, ${y.toFixed(2)}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it("opens on the lead alone, and shows the lead whenever it sings a line by itself", () => {
    for (const bar of [0, 1, 2, 3])
      expect(singersIn(wallShotAt(at(bar, 1)).shot)).toEqual(["lead"]);
    const roll = barOf("anatomy");
    // The roll call: the lead in the centre panel, and whoever answers for the part it names.
    for (let i = 0; i < 7; i++) {
      const { shot } = wallShotAt(at(roll + i, 1));
      expect(shot.insets.centre?.id, `bar ${roll + i}`).toBe("lead");
      expect(singersIn(shot).length).toBeGreaterThan(1);
    }
  });

  it("has the whole band on it when the band comes in, and at the end", () => {
    expect(singersIn(wallShotAt(at(barOf("riff"), 1)).shot).sort()).toEqual([...ids].sort());
    expect(singersIn(wallShotAt(at(barOf("tag"), 1)).shot).sort()).toEqual([...ids].sort());
  });
});
