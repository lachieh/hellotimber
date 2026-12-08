// The wide display's picture, after the record's own video: a wall of overlapping panels, each
// a window on a singer (a face, a mouth, a throat, a mirror image of the one beside it), cut on
// the bar. This is the storyboard: which wall, and what each of its panels shows, bar by bar.
// Pure.
import { BAR_S, LEAD_IN_S, SECTIONS } from "./score";

// ---------------------------------------------------------------- walls

/** A panel of a wall, in fractions of the display. */
export interface Panel {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

const panel = (id: string, x: number, y: number, w: number, h: number): Panel => ({
  id,
  x,
  y,
  w,
  h,
});

export type WallId = "collage" | "big" | "grid";

/**
 * The walls, each from its back panel to its front one (a later panel lies on the earlier).
 * `collage` is the video's usual wall: a column of three down the middle, a panel in each
 * corner, one each side, and slivers round the edge. `big` is its wall for close-ups, `grid` its
 * wall of mouths.
 */
export const WALLS: Readonly<Record<WallId, readonly Panel[]>> = {
  collage: [
    panel("back", 0, 0, 1, 1),
    panel("e1", 0, 0, 0.145, 0.395),
    panel("e2", 0, 0.393, 0.113, 0.404),
    panel("e3", 0, 0.795, 0.069, 0.205),
    panel("e4", 0.066, 0.795, 0.052, 0.205),
    panel("e5", 0.915, 0, 0.085, 0.3),
    panel("e6", 0.965, 0.305, 0.035, 0.335),
    panel("e7", 0.889, 0.64, 0.111, 0.058),
    panel("e8", 0.89, 0.697, 0.11, 0.303),
    panel("ml", 0.086, 0.256, 0.29, 0.394),
    panel("mr", 0.66, 0.245, 0.302, 0.392),
    panel("tl", 0.055, 0, 0.288, 0.258),
    panel("tr", 0.658, 0, 0.253, 0.242),
    panel("bl", 0.115, 0.64, 0.211, 0.36),
    panel("br", 0.639, 0.64, 0.249, 0.36),
    panel("top", 0.343, 0, 0.315, 0.3),
    panel("bottom", 0.327, 0.648, 0.31, 0.352),
    panel("centre", 0.372, 0.297, 0.309, 0.353),
  ],
  big: [
    panel("back", 0, 0, 1, 1),
    panel("a", 0, 0, 0.105, 0.335),
    panel("d", 0.878, 0, 0.122, 0.41),
    panel("e", 0, 0.333, 0.127, 0.56),
    panel("h", 0.938, 0.408, 0.062, 0.49),
    panel("i", 0, 0.845, 0.075, 0.155),
    panel("j", 0.078, 0.89, 0.06, 0.11),
    panel("k", 0.84, 0.895, 0.16, 0.105),
    panel("l", 0.54, 0.895, 0.302, 0.105),
    panel("b", 0.103, 0, 0.425, 0.42),
    panel("c", 0.527, 0, 0.353, 0.335),
    panel("g", 0.525, 0.333, 0.415, 0.565),
    panel("f", 0.13, 0.425, 0.415, 0.575),
  ],
  grid: [
    panel("back", 0, 0, 1, 1),
    panel("g0", 0, 0, 0.262, 0.5),
    panel("g2", 0.5, 0, 0.268, 0.52),
    panel("g5", 0.24, 0.47, 0.275, 0.53),
    panel("g7", 0.765, 0.48, 0.235, 0.52),
    panel("g1", 0.25, 0, 0.262, 0.478),
    panel("g3", 0.756, 0, 0.244, 0.488),
    panel("g4", 0, 0.492, 0.252, 0.508),
    panel("g6", 0.508, 0.512, 0.265, 0.488),
  ],
};

// ---------------------------------------------------------------- views

/** The part of a head a view centres on. */
export type Focus = "head" | "mouth" | "brow" | "throat";

/** A singer's head as a frame shows it. */
export interface View {
  readonly id: string;
  readonly focus: Focus;
  /** How much of the singer the frame's height takes in, in cm: 30 is a head and its hat, 6 a
   *  mouth. */
  readonly span: number;
  /** Shown as in a mirror, facing left. */
  readonly mirror?: boolean;
  /** The syllable it is singing: written beside its mouth as CHIMERA writes it ("word"), or
   *  across the picture ("shout"). */
  readonly caption?: "word" | "shout";
}

/** A head on the wall itself, behind the panels: every panel without a picture of its own is a
 *  window on it. Its focus sits at (`x`, `y`), in fractions of the display, whose
 *  height its span is measured against. */
export interface Placed extends View {
  readonly x: number;
  readonly y: number;
}

export interface Look {
  readonly wall: WallId;
  readonly plate: readonly Placed[];
  /** Panels with a picture of their own, or (null) left as bare silver. */
  readonly insets: Readonly<Record<string, View | null>>;
}

export interface Shot extends Look {
  /** The bar it cuts in on. */
  readonly bar: number;
}

const at = (view: View, x: number, y = 0.5): Placed => ({ ...view, x, y });
const head = (id: string, span = 24, mirror = false): View => ({
  id,
  focus: "head",
  span,
  mirror,
  caption: "word",
});
/** A mouth with what is round it: the tip of the nose, the chin, a moustache. */
const mouth = (id: string, span = 10, mirror = false): View => ({
  id,
  focus: "mouth",
  span,
  mirror,
});
/** A head much closer than the wall is high, as the wall's own picture: once, and in a mirror. */
const looming = (id: string, span = 15): Placed[] => [
  at({ id, focus: "head", span }, 0.24),
  at({ id, focus: "head", span, mirror: true }, 0.76),
];

// ---------------------------------------------------------------- looks

/** One singer everywhere, as the video opens: its face in the centre panel, its mouth in each
 *  corner, its brow above and its throat below, on a wall of its head. */
function corners(id: string): Look {
  return {
    wall: "collage",
    plate: looming(id),
    insets: {
      tl: mouth(id),
      tr: mouth(id, 10, true),
      bl: mouth(id, 12),
      br: mouth(id, 12, true),
      top: { id, focus: "brow", span: 10 },
      centre: head(id, 23),
      bottom: { id, focus: "throat", span: 13 },
    },
  };
}

/** A face in the centre panel, on a wall of the same head much closer. */
function face(id: string): Look {
  return {
    wall: "collage",
    plate: looming(id, 17),
    insets: { centre: head(id, 22), top: null, bottom: null },
  };
}

/** One mouth across the whole wall, and what it is singing across the rest. */
function bigMouth(id: string): Look {
  return {
    wall: "big",
    plate: [at({ id, focus: "mouth", span: 11.5, caption: "shout" }, 0.42, 0.5)],
    insets: {},
  };
}

/** A face on the close-up wall: itself in the front panel, its brow above, on a wall of it. */
function closeUp(id: string): Look {
  return {
    wall: "big",
    plate: [at({ id, focus: "head", span: 16, mirror: true }, 0.6, 0.5)],
    insets: { f: head(id, 23), c: { id, focus: "brow", span: 10, mirror: true } },
  };
}

/** A wall of one mouth, each the mirror of its neighbour. */
function mouths(id: string): Look {
  const insets: Record<string, View> = {};
  for (let i = 0; i < 8; i++) insets[`g${i}`] = mouth(id, 11, (i + (i >> 2)) % 2 === 1);
  return { wall: "grid", plate: [], insets };
}

/** Three of one singer across the wall, the outer two a little further off. */
function three(id: string): Look {
  return {
    wall: "collage",
    plate: [at(head(id, 33), 0.18), at(head(id, 27), 0.5), at(head(id, 33, true), 0.82)],
    insets: {},
  };
}

/** Three singers across the wall. */
function trio(a: string, b: string, c: string): Look {
  return {
    wall: "collage",
    plate: [at(head(a, 30), 0.17), at(head(b, 30), 0.5), at(head(c, 30, true), 0.83)],
    insets: {},
  };
}

/** `a` in the centre panel, between `b` and its mirror image (the video's bassists). `focus`
 *  is the part of `b` the wall shows. */
function between(a: string, b: string, focus: Focus = "head"): Look {
  const span = focus === "head" ? 31 : 14;
  const caption = focus === "head" ? "word" : undefined;
  return {
    wall: "collage",
    plate: [
      at({ id: b, focus, span, caption }, 0.2),
      at({ id: b, focus, span, caption, mirror: true }, 0.8),
    ],
    insets: { centre: head(a, 22), top: null, bottom: null },
  };
}

/** `a` in the centre panel, `b`'s mouth in each corner. */
function answered(a: string, b: string): Look {
  return {
    wall: "collage",
    plate: [],
    insets: {
      centre: head(a, 22),
      tl: mouth(b),
      tr: mouth(b, 10, true),
      bl: mouth(b, 12),
      br: mouth(b, 12, true),
      ml: null,
      mr: null,
    },
  };
}

/** Two singers face to face on the close-up wall, each one's mouth over the other. */
function duet(a: string, b: string): Look {
  return {
    wall: "big",
    plate: [],
    insets: { f: head(a, 23), g: head(b, 23, true), b: mouth(b, 11, true), c: mouth(a, 10) },
  };
}

/** `a` in the centre panel, three more round it: one either side, one above. */
function fronting(a: string, left: string, above: string, right: string): Look {
  return {
    wall: "collage",
    plate: [at(head(left, 31), 0.2), at(head(right, 31, true), 0.8)],
    insets: { centre: head(a, 22), top: head(above, 22), bottom: null },
  };
}

/** The lead in the centre panel, the choir round it. */
const withChoir = () => fronting("lead", "choir1", "choir2", "choir3");

/** A panel each: the first of `ids` in the centre, the rest round it (seven at most; a panel
 *  nobody is left for stays bare). */
function gathered(ids: readonly string[]): Look {
  const [middle, ...round] = ids;
  const panels = ["tl", "top", "tr", "ml", "mr", "bl", "br"];
  const insets: Record<string, View | null> = {};
  if (middle !== undefined) {
    insets.centre = head(middle, 22);
    insets.bottom = mouth(middle, 11);
  }
  panels.forEach((id, i) => {
    const singer = round[i];
    // Those right of the middle look back into the wall.
    insets[id] = singer === undefined ? null : head(singer, 23, id.endsWith("r"));
  });
  return { wall: "collage", plate: [], insets };
}

/** Everyone, a panel each: `middle` in the centre, the rest round it. */
function everyone(middle: string): Look {
  const band = ["choir1", "choir2", "choir3", "riff", "hats", "drums", "bass", "lead"];
  return gathered([middle, ...band.filter((id) => id !== middle)]);
}

// ---------------------------------------------------------------- the storyboard

const start = (id: string) => SECTIONS.find((section) => section.id === id)!.bar;
const INTRO = start("intro");
const CALL = start("call");
const RIFF = start("riff");
const HOOK_1 = start("hook1");
const ANATOMY = start("anatomy");
const TRADE = start("trade");
const HOOK_2 = start("hook2");
const TAG = start("tag");

const storyboard: readonly (readonly [bar: number, look: Look])[] = [
  // The opening scat, the lead alone: a cut a bar, as the video opens.
  [INTRO, corners("lead")],
  [INTRO + 1, bigMouth("lead")],
  [INTRO + 2, mouths("lead")],
  [CALL, face("lead")],
  // The band comes in.
  [RIFF, everyone("lead")],
  [RIFF + 1, everyone("riff")],
  [RIFF + 2, three("riff")],
  [RIFF + 3, closeUp("riff")],
  [RIFF + 3.6, face("lead")],
  [RIFF + 5, trio("drums", "bass", "hats")],
  [RIFF + 6, between("bass", "drums")],
  [RIFF + 7, mouths("hats")],
  [RIFF + 7.6, closeUp("lead")],
  // The hook.
  [HOOK_1, corners("lead")],
  [HOOK_1 + 1, between("lead", "riff")],
  [HOOK_1 + 2, trio("choir1", "choir2", "choir3")],
  [HOOK_1 + 3, withChoir()],
  [HOOK_1 + 4, everyone("lead")],
  [HOOK_1 + 5, bigMouth("lead")],
  [HOOK_1 + 6, duet("riff", "lead")],
  [HOOK_1 + 7, three("lead")],
  // The roll call: the lead names a part of a voice, and whoever answers for it is either side.
  [ANATOMY, between("lead", "hats", "throat")],
  [ANATOMY + 1, withChoir()],
  [ANATOMY + 2, answered("lead", "hats")],
  [ANATOMY + 3, between("lead", "hats", "mouth")],
  [ANATOMY + 4, between("lead", "bass")],
  [ANATOMY + 5, answered("lead", "hats")],
  [ANATOMY + 6, between("lead", "hats", "throat")],
  [ANATOMY + 7, everyone("lead")],
  // The trade: the lead, then its answer.
  [TRADE, closeUp("lead")],
  [TRADE + 1, three("riff")],
  [TRADE + 2, corners("lead")],
  [TRADE + 3, trio("choir1", "choir2", "choir3")],
  [TRADE + 4, bigMouth("lead")],
  [TRADE + 5, duet("drums", "hats")],
  [TRADE + 6, withChoir()],
  [TRADE + 7, face("lead")],
  // The hook again, everyone.
  [HOOK_2, everyone("lead")],
  [HOOK_2 + 1, mouths("lead")],
  [HOOK_2 + 2, duet("lead", "riff")],
  [HOOK_2 + 3, between("lead", "riff")],
  [HOOK_2 + 4, trio("drums", "bass", "hats")],
  [HOOK_2 + 5, between("bass", "drums")],
  [HOOK_2 + 6, everyone("riff")],
  [HOOK_2 + 7, corners("lead")],
  [HOOK_2 + 7.6, withChoir()],
  [TAG, everyone("lead")],
];

/** The storyboard: from its bar on, the wall shows this. */
export const SHOTS: readonly Shot[] = storyboard.map(([bar, look]) => ({ bar, ...look }));

/** The shot on the wall at `t`, and which one of the storyboard it is. */
export function shotAt(t: number): { readonly shot: Shot; readonly index: number } {
  const bar = (t - LEAD_IN_S) / BAR_S;
  let index = 0;
  SHOTS.forEach((shot, i) => {
    if (bar >= shot.bar) index = i;
  });
  return { shot: SHOTS[index]!, index };
}

/** The singers a look shows. */
export function singersIn(look: Look): string[] {
  const views = [...look.plate, ...Object.values(look.insets)];
  return [...new Set(views.flatMap((view) => (view === null ? [] : [view.id])))];
}

// ---------------------------------------------------------------- layouts

/** One of the storyboard's looks, to hold the wall on whatever the song is doing. */
export interface Layout {
  readonly id: string;
  readonly name: string;
  /** How many singers it shows. */
  readonly seats: number;
  /** The look with these singers in its seats, the most prominent first. */
  readonly look: (ids: readonly string[]) => Look;
}

/** The storyboard's looks by name, in the order a listener is offered them. */
export const LAYOUTS: readonly Layout[] = [
  { id: "face", name: "Solo", seats: 1, look: ([a]) => face(a!) },
  { id: "corners", name: "Corners", seats: 1, look: ([a]) => corners(a!) },
  { id: "closeUp", name: "Close-up", seats: 1, look: ([a]) => closeUp(a!) },
  { id: "bigMouth", name: "Big mouth", seats: 1, look: ([a]) => bigMouth(a!) },
  { id: "mouths", name: "Mouths", seats: 1, look: ([a]) => mouths(a!) },
  { id: "three", name: "Triple", seats: 1, look: ([a]) => three(a!) },
  { id: "duet", name: "Duet", seats: 2, look: ([a, b]) => duet(a!, b!) },
  { id: "between", name: "Between", seats: 2, look: ([a, b]) => between(a!, b!) },
  { id: "answered", name: "Answered", seats: 2, look: ([a, b]) => answered(a!, b!) },
  { id: "trio", name: "3 up", seats: 3, look: ([a, b, c]) => trio(a!, b!, c!) },
  { id: "fronting", name: "4 up", seats: 4, look: ([a, b, c, d]) => fronting(a!, b!, c!, d!) },
  { id: "everyone", name: "Everyone", seats: 8, look: gathered },
];

/** A layout's id for "follow the storyboard". */
export const FOLLOW = "song";

/** Which picture the wall shows at `t`: a number for the storyboard's shot (as `shotAt`), or
 *  past its last for the layout a listener holds it on. */
export function cutAt(t: number, layout: string): number {
  const held = LAYOUTS.findIndex((other) => other.id === layout);
  return held < 0 ? shotAt(t).index : SHOTS.length + held;
}

/**
 * The look of cut `cut` with only the singers `on` (the most prominent first). A shot of the
 * storyboard loses the singers who are off: their panels go bare. A layout seats those who are
 * on, round again if it has seats to spare, except that everyone is each singer once.
 */
export function lookOf(cut: number, on: readonly string[]): Look {
  const shot = SHOTS[cut];
  if (shot !== undefined) {
    const shown = (view: View) => on.includes(view.id);
    return {
      wall: shot.wall,
      plate: shot.plate.filter(shown),
      insets: Object.fromEntries(
        Object.entries(shot.insets).map(([id, view]) => [
          id,
          view === null || shown(view) ? view : null,
        ]),
      ),
    };
  }
  const layout = LAYOUTS[cut - SHOTS.length];
  if (layout === undefined || on.length === 0) return { wall: "collage", plate: [], insets: {} };
  if (layout.seats >= on.length) {
    return layout.look(
      layout.seats > 4 ? on : Array.from({ length: layout.seats }, (_, i) => on[i % on.length]!),
    );
  }
  return layout.look(on.slice(0, layout.seats));
}
