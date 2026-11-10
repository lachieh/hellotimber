// Whether the stock phone can show a game (plan 28 D12, D19): the SDK checks a manifest's
// structure; this checks what only the host knows: that every label is drawable in the stock face
// its screen uses and fits where that screen puts it, and that the game's id is free in the
// Games menu. It bounds nothing else a game may choose.
import { validateManifest, type GameManifest } from "@hellotimber/nokia-games-sdk";
import { ROW_TEXT_WIDTH } from "@hellotimber/nokia-kit/ui/display/list-rows";
import { missingStockGlyphs, type StockFontName } from "@hellotimber/nokia-kit/ui/resources";
import { textWidth } from "@hellotimber/nokia-kit/ui/text/layout";
import { STOCK_TREE } from "../../firmware/generated/stock-tree";

/** A note's lines run across the whole LCD in the large face, and it holds three. */
const NOTE_WIDTH = 84;
const NOTE_LINES = 3;
/** The second line of a choice's confirmation (`Maze 1` / `selected`, `tree/08-games/8-1-3-*`). */
const SELECTED = "selected";

/** The slugs the stock Games level has: an extra game's id may be none of them. */
const STOCK_GAME_SLUGS: readonly string[] = (
  STOCK_TREE.find((node) => node.slug === "games")?.children ?? []
).map((child) => child.slug);

const quoted = (chars: readonly string[]): string =>
  chars.map((ch) => JSON.stringify(ch)).join(", ");

/**
 * The lines of the note a chosen option shows: the option's words filling large-face lines, then
 * `selected`. Undefined when a word is wider than a line.
 */
function selectedLines(option: string): string[] | undefined {
  const lines: string[] = [];
  let line = "";
  for (const word of option.split(" ").filter((each) => each !== "")) {
    if (textWidth("large", word) > NOTE_WIDTH) return undefined;
    const joined = line === "" ? word : `${line} ${word}`;
    if (textWidth("large", joined) <= NOTE_WIDTH) {
      line = joined;
      continue;
    }
    lines.push(line);
    line = word;
  }
  if (line !== "") lines.push(line);
  return [...lines, SELECTED];
}

/** The `<option>` / `selected` note of a choice (D5); the manifest has passed `validateStockGame`. */
export function selectedNote(option: string): readonly string[] {
  const lines = selectedLines(option);
  if (lines === undefined || lines.length > NOTE_LINES) {
    throw new Error(`Option "${option}" does not fit its "selected" note.`);
  }
  return lines;
}

/**
 * Problems that keep `manifest` off the stock phone: [] when it can be shown. Each names the
 * game, the field and what is wrong with it (a missing glyph, a label wider than its row).
 */
export function validateStockGame(manifest: GameManifest): string[] {
  let checked: GameManifest;
  try {
    checked = validateManifest(manifest);
  } catch (error) {
    const id = (manifest as { id?: unknown } | null)?.id;
    return [`Game ${JSON.stringify(id)}: ${(error as Error).message}.`];
  }
  const problems: string[] = [];
  const game = `Game "${checked.id}"`;
  const glyphs = (field: string, text: string, font: StockFontName): boolean => {
    const missing = missingStockGlyphs(text, font);
    if (missing.length === 0) return true;
    problems.push(
      `${game}: ${field} "${text}" has characters the stock ${font} font lacks: ${quoted(missing)}.`,
    );
    return false;
  };
  /** A label of a rows list: small-face glyphs on one row. */
  const row = (field: string, text: string): void => {
    if (text.includes("\n")) {
      problems.push(`${game}: ${field} "${text}" has a line break; a list row is one line.`);
      return;
    }
    if (!glyphs(field, text, "small")) return;
    const width = textWidth("small", text);
    if (width > ROW_TEXT_WIDTH) {
      problems.push(
        `${game}: ${field} "${text}" is ${width} columns wide; a list row holds ${ROW_TEXT_WIDTH}.`,
      );
    }
  };

  if (STOCK_GAME_SLUGS.includes(checked.id)) {
    problems.push(`${game}: id is a stock Games entry's (${STOCK_GAME_SLUGS.join(", ")}).`);
  }
  row("name", checked.name);
  checked.menu.forEach((item, i) => {
    const at = `menu[${i}]`;
    if (item.kind === "play") row(`${at}.label`, item.label);
    else if (item.kind === "choice") {
      row(`${at}.label`, item.label);
      item.options.forEach((option, j) => {
        const field = `${at}.options[${j}]`;
        row(field, option);
        if (option.includes("\n") || !glyphs(`${field} (its "selected" note)`, option, "large")) {
          return;
        }
        const lines = selectedLines(option);
        if (lines === undefined || lines.length > NOTE_LINES) {
          problems.push(
            `${game}: ${field} "${option}" does not fit its "selected" note: ` +
              `${NOTE_LINES - 1} large-face lines of ${NOTE_WIDTH} columns.`,
          );
        }
      });
    } else if (item.kind === "instructions") {
      // The shell wraps the text and continues it on further screens: only its glyphs matter.
      item.pages.forEach((page, j) => glyphs(`${at}.pages[${j}]`, page, "thin"));
    }
  });
  return problems;
}

/**
 * The problems of the games a phone is given, in order: each game's own (`validateStockGame`),
 * and an id two of them share.
 */
export function stockGameProblems(manifests: readonly GameManifest[]): string[] {
  const problems = manifests.flatMap((manifest) => validateStockGame(manifest));
  const seen = new Set<string>();
  for (const { id } of manifests) {
    if (seen.has(id)) problems.push(`Game "${id}": its id is given twice.`);
    seen.add(id);
  }
  return problems;
}
