// Extra games in the Games menu (plan 28 D3, D5): each game module becomes a rows level whose
// entries are its manifest's menu items, every one a stock screen the phone already has: the
// Level page, an option list and its `selected` note, the Top score note and the text pages. The
// games themselves (New game, Continue) are the shell's (`SdkShell`, session.ts).
import {
  ApplicationEntry,
  MenuLevel,
  MenuOrder,
  MenuSlug,
  SubmenuEntry,
  type MenuEntry,
} from "@heywood.dev/phone-core";
import type { GameManifest, GameMenuItem, GameModule } from "@heywood.dev/nokia-games-sdk";
import { timelineById } from "@heywood.dev/nokia-kit/ui/timelines";
import { StockFlowApplication, type Widget } from "@heywood.dev/nokia-kit/ui/widgets/flow";
import { note, type NoteSound } from "@heywood.dev/nokia-kit/ui/widgets/note";
import { textPages, wrapTextPages } from "@heywood.dev/nokia-kit/ui/widgets/text-pages";
import { levelPage } from "../../widgets/level-bar";
import { OptionListWidget } from "../../widgets/option-list";
import type { SdkGameStore } from "./record";
import { sdkSplashIntro } from "./splash";
import { selectedNote } from "./validate";

/** What runs the games of a phone: the menu asks it for their screens and their state. */
export interface SdkShell {
  readonly store: SdkGameStore;
  /** Whether the game was left with Navi or C and waits for Continue. */
  suspended(id: string): boolean;
  /** New game: a fresh session in `mode` (a suspended one is discarded). */
  play(module: GameModule, mode: string): Widget;
  /** Continue: the suspended session. */
  resume(module: GameModule): Widget;
}

/** The extra games of a phone, in menu order, and what runs them. */
export interface ExtraGames {
  readonly modules: readonly GameModule[];
  readonly shell: SdkShell;
}

/** The stock `Continue`, heading a game's menu while the game is suspended (plan 23 D10). */
export const CONTINUE_SLUG = "continue";
const CONTINUE_LABEL = "Continue";

/** The Level page draws Snake II's bars: nine at most, whatever the game's highest level. */
const LEVEL_BARS = "level/snake";
const LEVEL_MAX_BARS = 9;
/** The soft key of a Level page and of an option list (`tree/08-games/8-1-2`, `8-1-3`). */
const OK = "OK";
/** A chosen option's note plays Snake II's Mazes confirmation (`tree/08-games/8-1-3-1`). */
const SELECTED_TIMELINE = "8-1-3-1";
/** The Top score note plays Snake II's (`tree/08-games/8-1-4`). */
const TOP_SCORE_TIMELINE = "8-1-4";
const TOP_SCORE_LINE = "Top score:";
/** The soft key of Instructions pages (P12). */
const MORE = "More";

/** The slug of the item a game's menu returns to when a game ends: its first, a `play`. */
export function newGameSlug(manifest: GameManifest): string {
  const first = manifest.menu[0];
  if (first?.kind !== "play") throw new Error(`Game "${manifest.id}" does not start with a play.`);
  return first.slug;
}

function slugOf(item: GameMenuItem): string {
  return item.kind === "play" || item.kind === "choice" ? item.slug : item.kind;
}

function labelOf(item: GameMenuItem): string {
  switch (item.kind) {
    case "play":
    case "choice":
      return item.label;
    case "level":
      return "Level";
    case "top-score":
      return "Top score";
    case "instructions":
      return "Instructions";
  }
}

/** The first screen of the flow a menu item opens. */
function screenOf(
  item: GameMenuItem,
  module: GameModule,
  shell: SdkShell,
  sound: NoteSound,
): () => Widget {
  const { manifest } = module;
  const { store } = shell;
  switch (item.kind) {
    case "play":
      return () => shell.play(module, item.mode ?? "");
    case "level": {
      const level = manifest.level;
      if (level === undefined) throw new Error(`Game "${manifest.id}" has a Level and no levels.`);
      return () =>
        levelPage({
          settings: {
            number: () => store.level(manifest),
            setNumber: (_key, value) => store.setLevel(manifest, value),
          },
          key: manifest.id,
          max: level.max,
          maxBars: LEVEL_MAX_BARS,
          bars: LEVEL_BARS,
          softkey: OK,
        });
    }
    case "choice": {
      const timeline = timelineById(SELECTED_TIMELINE, "a chosen option's note");
      const notes = item.options.map((option) => selectedNote(option));
      return () =>
        new OptionListWidget({
          labels: item.options,
          softkey: OK,
          opening: store.choices(manifest)[item.slug]!,
          choose(index, flow) {
            store.setChoice(manifest, item.slug, index);
            flow.replace(note({ lines: notes[index]!, timeline, sound, handover: true }));
          },
        });
    }
    case "top-score": {
      const timeline = timelineById(TOP_SCORE_TIMELINE, "the Top score note");
      // As Snake II's: back on New game, or on Continue while the game is suspended.
      return () =>
        note({
          lines: [TOP_SCORE_LINE, String(store.topScore(manifest))],
          timeline,
          end: { select: shell.suspended(manifest.id) ? CONTINUE_SLUG : newGameSlug(manifest) },
          sound,
          handover: true,
        });
    }
    case "instructions": {
      const pages = wrapTextPages(item.pages);
      return () => textPages({ pages, softkey: MORE });
    }
  }
}

/**
 * The level of one game: slug = its id, label = its name, its splash as the intro, and its menu
 * items numbered 1… in order. A game that suspends is headed by Continue while it is suspended,
 * and opens on it then.
 */
function gameLevel(
  module: GameModule,
  order: number,
  levelPath: string,
  shell: SdkShell,
  sound: NoteSound,
): SubmenuEntry {
  const { manifest } = module;
  const path = `${levelPath}/${manifest.id}`;
  const application = (slug: string, root: () => Widget) =>
    new StockFlowApplication(`stock:${path}/${slug}`, root);
  const lead = manifest.suspend
    ? new ApplicationEntry(
        new MenuSlug(CONTINUE_SLUG),
        new MenuOrder(1),
        CONTINUE_LABEL,
        application(CONTINUE_SLUG, () => shell.resume(module)),
      )
    : undefined;
  const offset = lead === undefined ? 1 : 2;
  const items = manifest.menu.map(
    (item, i): MenuEntry =>
      new ApplicationEntry(
        new MenuSlug(slugOf(item)),
        new MenuOrder(i + offset),
        labelOf(item),
        application(slugOf(item), screenOf(item, module, shell, sound)),
      ),
  );
  const suspended = () => shell.suspended(manifest.id);
  return new SubmenuEntry(
    new MenuSlug(manifest.id),
    new MenuOrder(order),
    manifest.name,
    new MenuLevel(lead === undefined ? items : [lead, ...items]),
    undefined,
    {
      presentation: "rows",
      softkey: "Select",
      intro: sdkSplashIntro(`stock:intro:${path}`, manifest.splash),
      ...(lead === undefined
        ? {}
        : {
            opening: () => (suspended() ? lead : undefined),
            shown: (child: MenuEntry) => child !== lead || suspended(),
          }),
    },
  );
}

/**
 * The entries `games` add to the level at `levelPath` (`games`), taking the menu numbers
 * `firstOrder`, `firstOrder + 1`, … in the order given (D3).
 */
export function sdkGameEntries(
  games: ExtraGames,
  firstOrder: number,
  levelPath: string,
  sound: NoteSound,
): SubmenuEntry[] {
  return games.modules.map((module, i) =>
    gameLevel(module, firstOrder + i, levelPath, games.shell, sound),
  );
}
