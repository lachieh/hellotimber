// Lachlan's own firmware for the homepage phone (plan 32 D1, D2): the stock handset, look and
// navigation with a menu tree of his sections. Each section's LCD form comes from its content
// record (D14). Chat and Snake II are the stock features, remounted from their stock places
// (Chat 3, Games 8) to theirs here.
import {
  composeFirmware,
  remountFeature,
  STOCK_FIRMWARE,
  STOCK_HANDSET,
  type Firmware,
  type FirmwareNode,
  type StockFeature,
  type StockTreeNode,
} from "@hellotimber/nokia-os";
import { CHAT } from "../../content/chat";
import { CONTACT } from "../../content/contact";
import { GAMES } from "../../content/games";
import type {
  GameId,
  Lcd,
  LinkTarget,
  PageSection,
  TopLevelSectionId,
} from "../../content/section";
import { SECTIONS } from "../../content/sections";
import { HOME_ICONS } from "./icons";
import { readerPages } from "./lcd";

/** Follows a link leaf: a URL off the site, or one of its pages. */
export type OpenLink = (target: LinkTarget) => void;

const STOCK_CHAT = "3";
const STOCK_GAMES = "8";
const STOCK_SNAKE = "8-1";

/** `node` and its subtree renumbered from `from` to `to`. */
function renumber(node: StockTreeNode, from: string, to: string): StockTreeNode {
  return {
    ...node,
    number: to + node.number.slice(from.length),
    ...(node.children === undefined
      ? {}
      : { children: node.children.map((child) => renumber(child, from, to)) }),
  };
}

function stockNode(number: string): StockTreeNode {
  return STOCK_FIRMWARE.treePath(number).at(-1)!;
}

function stockFeature(name: string): StockFeature {
  const feature = STOCK_FIRMWARE.features.find((f) => f.name === name);
  if (feature === undefined) throw new Error(`No stock feature "${name}".`);
  return feature;
}

/**
 * The stock Games feature's Snake II part: Continue after a paused game, and Top score's return
 * to New game. The rest binds the games this firmware leaves out (Space impact, Bantumi, Pairs II).
 */
function snakeGames(): StockFeature {
  const games = stockFeature("games");
  const lead = games.leads?.[STOCK_SNAKE];
  const topScore = games.widgets?.noteEnds?.[`${STOCK_SNAKE}-4`];
  if (lead === undefined || topScore === undefined) throw new Error("Stock Games has no Snake II.");
  return {
    name: "games",
    leads: { [STOCK_SNAKE]: lead },
    widgets: { noteEnds: { [`${STOCK_SNAKE}-4`]: topScore } },
  };
}

const GAME_MOUNTS = {
  snake: {
    number: STOCK_SNAKE,
    features: () => [snakeGames(), stockFeature("games-snake")],
  },
} satisfies Record<GameId, { number: string; features: () => StockFeature[] }>;

/** A section's node: reader pages, or a rows list of readers and links. */
function pageNode(section: PageSection, number: string): FirmwareNode {
  const base = { number, slug: section.id, label: section.label };
  const graphic = HOME_ICONS[section.id as keyof typeof HOME_ICONS];
  return {
    ...base,
    ...(graphic === undefined ? {} : { graphic }),
    ...lcdNode(section.lcd, number),
  };
}

function lcdNode(lcd: Lcd, number: string): Pick<StockTreeNode, "opens" | "children"> {
  if (lcd.kind === "reader") return { opens: { kind: "text-pages", pages: readerPages(lcd.text) } };
  return {
    opens: { kind: "submenu", presentation: "rows", softkey: "Select" },
    children: lcd.items.map((item, i) => ({
      number: `${number}-${i + 1}`,
      slug: item.slug,
      label: item.label,
      opens:
        item.opens.kind === "reader"
          ? { kind: "text-pages", pages: readerPages(item.opens.text) }
          : // Bound by the links feature: Select opens the link and the list stays.
            { kind: "no-response", lines: [] },
    })),
  };
}

/** The tree: one top-level item per section, in the sections' order. */
function homeTree(
  chat: FirmwareNode,
  games: FirmwareNode,
): { tree: FirmwareNode[]; links: Record<string, LinkTarget> } {
  const links: Record<string, LinkTarget> = {};
  const tree = SECTIONS.map((section, i): FirmwareNode => {
    if (section.kind === "games") return games;
    const number = String(i + 1);
    if (section.lcd.kind === "list") {
      section.lcd.items.forEach((item, j) => {
        if (item.opens.kind !== "reader") links[`${number}-${j + 1}`] = item.opens;
      });
    }
    const page = pageNode(section, number);
    return section.id === CONTACT.id
      ? { ...page, children: [...(page.children ?? []), chat] }
      : page;
  });
  return { tree, links };
}

/** The tree position of `section` (its top-level number). */
function sectionNumber(section: TopLevelSectionId): string {
  return String(SECTIONS.findIndex((s) => s.id === section) + 1);
}

/** The homepage firmware; its link items call `open`. */
export function homeFirmware(open: OpenLink): Firmware {
  const chatNumber = `${sectionNumber(CONTACT.id)}-${CONTACT.lcd.items.length + 1}`;
  const chat = {
    ...renumber(stockNode(STOCK_CHAT), STOCK_CHAT, chatNumber),
    slug: CHAT.id,
    label: CHAT.label,
  };
  const gamesNumber = sectionNumber(GAMES.id);
  const gameFeatures: StockFeature[] = [];
  const games = {
    ...stockNode(STOCK_GAMES),
    number: gamesNumber,
    slug: GAMES.id,
    label: GAMES.label,
    children: GAMES.entries.map((game, i) => {
      const mount = GAME_MOUNTS[game.id];
      const number = `${gamesNumber}-${i + 1}`;
      for (const feature of mount.features()) {
        gameFeatures.push(remountFeature(feature, mount.number, number));
      }
      return {
        ...renumber(stockNode(mount.number), mount.number, number),
        slug: game.id,
        label: game.label,
      };
    }),
  };
  const { tree, links } = homeTree(chat, games);
  const linksFeature: StockFeature = {
    name: "home-links",
    screens: Object.fromEntries(
      Object.entries(links).map(([number, target]) => [
        number,
        () => () => {
          open(target);
          return undefined;
        },
      ]),
    ),
  };
  return composeFirmware({
    handset: STOCK_HANDSET,
    tree,
    features: [
      remountFeature(stockFeature("chat"), STOCK_CHAT, chatNumber),
      ...gameFeatures,
      // The stock notes' timelines by text (`Done`): no node numbers to move.
      stockFeature("note-styles"),
      linksFeature,
    ],
  });
}
