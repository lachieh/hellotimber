// What the phone keeps for SDK games (plan 28 D9): one `sdk-games` EEPROM record, an entry per
// game id with its top score, level, choices and saved bytes. Absent fields take the manifest's
// defaults. Content that no longer fits an installed game's manifest is dropped when it is read;
// entries of games that are not installed now are kept, so uninstalling destroys no score. The
// record has no `factory`: Restore factory settings keeps it.
import {
  decodeBase64,
  encodeBase64,
  MAX_SESSION_MS,
  MAX_STORAGE_BYTES,
  type GameManifest,
} from "@hellotimber/nokia-games-sdk";
import type { EepromRecord, StockEeprom } from "../../firmware/eeprom";

/** One game's stored values; every field is optional (absent: the manifest's default). */
export interface SdkGameEntry {
  topScore?: number;
  level?: number;
  /** The chosen option's index, by choice slug. */
  choices?: Record<string, number>;
  /** The game's saved bytes, base64. */
  data?: string;
}

export interface SdkGamesValue {
  games: Record<string, SdkGameEntry>;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

const isCount = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** The bytes of stored `data`; undefined when it is not base64. */
function bytesOf(data: string): Uint8Array | undefined {
  try {
    return decodeBase64(data);
  } catch {
    return undefined;
  }
}

/**
 * One stored entry. A field of the wrong type is a bad shape and throws; a value no game could
 * have written (a negative score, data that is not base64 or over the host's quota) is dropped.
 */
function decodeEntry(id: string, value: unknown): SdkGameEntry {
  if (!isPlainObject(value)) throw new Error(`games.${id} is not an object.`);
  const entry: SdkGameEntry = {};
  const { topScore, level, choices, data } = value;
  if (topScore !== undefined) {
    if (typeof topScore !== "number") throw new Error(`games.${id}.topScore is not a number.`);
    if (isCount(topScore) && topScore <= MAX_SESSION_MS) entry.topScore = topScore;
  }
  if (level !== undefined) {
    if (typeof level !== "number") throw new Error(`games.${id}.level is not a number.`);
    if (isCount(level) && level >= 1) entry.level = level;
  }
  if (choices !== undefined) {
    if (!isPlainObject(choices)) throw new Error(`games.${id}.choices is not an object.`);
    const kept: Record<string, number> = {};
    for (const [slug, index] of Object.entries(choices)) {
      if (typeof index !== "number") {
        throw new Error(`games.${id}.choices.${slug} is not a number.`);
      }
      if (isCount(index)) kept[slug] = index;
    }
    if (Object.keys(kept).length > 0) entry.choices = kept;
  }
  if (data !== undefined) {
    if (typeof data !== "string") throw new Error(`games.${id}.data is not text.`);
    const bytes = bytesOf(data);
    if (bytes !== undefined && bytes.length <= MAX_STORAGE_BYTES) entry.data = data;
  }
  return entry;
}

/** The `sdk-games` record (plan 15 D2), version 1. */
export const SDK_GAMES_RECORD: EepromRecord<SdkGamesValue> = {
  name: "sdk-games",
  version: 1,
  initial: () => ({ games: {} }),
  decode(data) {
    if (!isPlainObject(data) || !isPlainObject(data.games)) {
      throw new Error("games is not an object.");
    }
    const games: Record<string, SdkGameEntry> = {};
    for (const [id, entry] of Object.entries(data.games)) games[id] = decodeEntry(id, entry);
    return { games };
  },
  encode: (value) => ({ games: value.games }),
};

/**
 * A phone's SDK game values over its EEPROM. Reads take the game's manifest and return its
 * default wherever the stored value is absent or stale (a level above `level.max`, an option
 * index out of range, data over `storageBytes`); writes are immediate.
 */
export class SdkGameStore {
  readonly #eeprom: StockEeprom;

  constructor(eeprom: StockEeprom) {
    this.#eeprom = eeprom;
  }

  #entry(id: string): SdkGameEntry {
    const games = this.#eeprom.peek(SDK_GAMES_RECORD).games;
    return Object.hasOwn(games, id) ? games[id]! : {};
  }

  #update(id: string, change: (entry: SdkGameEntry) => void): void {
    const value = this.#eeprom.read(SDK_GAMES_RECORD);
    const entry = Object.hasOwn(value.games, id) ? value.games[id]! : {};
    change(entry);
    value.games[id] = entry;
    this.#eeprom.write(SDK_GAMES_RECORD, value);
  }

  topScore(manifest: GameManifest): number {
    return this.#entry(manifest.id).topScore ?? 0;
  }

  setTopScore(manifest: GameManifest, score: number): void {
    this.#update(manifest.id, (entry) => {
      entry.topScore = score;
    });
  }

  /** The level New game starts at: 1 for a game without levels. */
  level(manifest: GameManifest): number {
    const level = manifest.level;
    if (level === undefined) return 1;
    const stored = this.#entry(manifest.id).level;
    return stored !== undefined && stored <= level.max ? stored : level.initial;
  }

  setLevel(manifest: GameManifest, level: number): void {
    this.#update(manifest.id, (entry) => {
      entry.level = level;
    });
  }

  /** The chosen option of each of the manifest's choices, by slug. */
  choices(manifest: GameManifest): Record<string, number> {
    const stored = this.#entry(manifest.id).choices ?? {};
    const choices: Record<string, number> = {};
    for (const item of manifest.menu) {
      if (item.kind !== "choice") continue;
      const index = Object.hasOwn(stored, item.slug) ? stored[item.slug]! : undefined;
      choices[item.slug] =
        index !== undefined && index < item.options.length ? index : item.initial;
    }
    return choices;
  }

  setChoice(manifest: GameManifest, slug: string, index: number): void {
    this.#update(manifest.id, (entry) => {
      entry.choices = { ...entry.choices, [slug]: index };
    });
  }

  /** The game's saved bytes: none when nothing is stored or it is over the game's quota. */
  data(manifest: GameManifest): Uint8Array {
    const stored = this.#entry(manifest.id).data;
    const bytes = stored === undefined ? undefined : bytesOf(stored);
    const quota = manifest.storageBytes ?? 0;
    return bytes !== undefined && bytes.length <= quota ? bytes : new Uint8Array(0);
  }

  setData(manifest: GameManifest, bytes: Uint8Array): void {
    this.#update(manifest.id, (entry) => {
      entry.data = encodeBase64(bytes);
    });
  }
}
