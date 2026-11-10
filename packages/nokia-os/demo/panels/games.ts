// Extra and user games (plan 28 D15): the games the phone gets in Menu › Games after Pairs II.
// First-party games run in the page; a user's `nokia-game 1` package (a file, or a URL this page
// fetches) is installed into the sandbox (`@hellotimber/nokia-games-sandbox`, a devDependency of
// the demo only), where each session runs in a worker with no network. Installed packages are
// kept in IndexedDB (`../games-store`). The menu is built with the phone, so every change
// restarts it. The one game this file names is 2048 (`@hellotimber/nokia-games`, a devDependency
// of the demo only), the extra game; every other, Doom (plan 34) included, is a package a user
// installs.
import { game2048 } from "@hellotimber/nokia-games";
import {
  localGame,
  recording,
  type GameModule,
  type GameSession,
} from "@hellotimber/nokia-games-sdk";
import { createGameSandbox, type GameSandbox } from "@hellotimber/nokia-games-sandbox";
import { validateStockGame } from "../../src/index";
import { forgetGame, storeGame, storedGames, type StoredGame } from "../games-store";
import { byId, html, type DemoHost, type DemoPanel } from "../panel";

/** A module that runs in the page and remembers its last session's keys (Copy replay). */
type RecordedGame = GameModule & { lastReplay(): string | undefined };

/**
 * The first-party games behind the Extra games box: modules that run in the page, in menu order.
 * An installed package with the id of one takes its place in the menu (`extraGames`).
 */
const EXTRA_GAMES: readonly RecordedGame[] = [recording(localGame(game2048))];

/** A user's game in the sandbox. */
interface InstalledGame {
  readonly id: string;
  readonly name: string;
  readonly source: string;
  readonly module: GameModule;
  /** Whether the package is in IndexedDB: one that is not is gone at the next load. */
  readonly saved: boolean;
}

/** What the panel measured of the last session of a sandboxed game, in ms. */
interface SessionTiming {
  readonly name: string;
  /** `start()` to the reply that carries the first frame (the worker, lockdown, load and `update(0)`). */
  startMs: number | undefined;
  /** Each later message's wait for its reply: the play watchdog allows 1000 ms. */
  readonly replies: number[];
  /** Each key-down's wait for the next frame the phone was given. */
  readonly keyToFrame: number[];
}

let host: DemoHost | undefined;
let sandbox: GameSandbox | undefined;
let installed: InstalledGame[] = [];
let selfTest = "not run";
let timing: SessionTiming | undefined;
let timingShown = 0;
/** The game of the last session started, and its replay if it runs in the page. */
let lastPlayed: { readonly name: string; readonly replay?: () => string | undefined } | undefined;
/** The sessions of the running phone: a new phone ends them, and with them their workers. */
const sessions = new Set<GameSession>();

let extra: HTMLInputElement | undefined;
let list: HTMLUListElement | undefined;
let note: HTMLParagraphElement | undefined;
let replayBox: HTMLTextAreaElement | undefined;
let timingLine: HTMLParagraphElement | undefined;

const message = (cause: unknown): string =>
  cause instanceof Error ? cause.message : String(cause);

function say(text: string, failed = false): void {
  if (note === undefined) return;
  note.textContent = text;
  note.classList.toggle("error", failed);
}

const median = (values: readonly number[]): number =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const worst = (values: readonly number[]): number => values.reduce((a, b) => Math.max(a, b), 0);
const ms = (value: number): string => (value < 10 ? value.toFixed(1) : value.toFixed(0));

function timingText(): string {
  if (timing === undefined) return "";
  const { name, startMs, replies, keyToFrame } = timing;
  const parts = [`${name}: first frame ${startMs === undefined ? "…" : `${ms(startMs)} ms`}`];
  if (replies.length > 0) {
    parts.push(
      `${replies.length} replies, median ${ms(median(replies))} ms, worst ${ms(worst(replies))} ms`,
    );
  }
  if (keyToFrame.length > 0) {
    parts.push(
      `key to frame (${keyToFrame.length}): median ${ms(median(keyToFrame))} ms, worst ${ms(worst(keyToFrame))} ms`,
    );
  }
  return parts.join(" · ");
}

/**
 * `module` with its sessions known to the panel: they end with the phone, and a sandboxed
 * session (one with `settled()`) is timed against the watchdogs.
 */
function tracked(module: GameModule | RecordedGame): GameModule {
  return {
    manifest: module.manifest,
    start(start, fonts) {
      const session = module.start(start, fonts);
      sessions.add(session);
      lastPlayed = {
        name: module.manifest.name,
        replay: "lastReplay" in module ? () => module.lastReplay() : undefined,
      };
      const settled = (session as { settled?: () => Promise<void> }).settled?.bind(session);
      if (settled === undefined) return session;

      const current: SessionTiming = {
        name: module.manifest.name,
        startMs: undefined,
        replies: [],
        keyToFrame: [],
      };
      timing = current;
      // For a scripted check of the watchdogs (the first replies, where an engine compiles).
      (window as { nokiaGameTiming?: SessionTiming }).nokiaGameTiming = current;
      const began = performance.now();
      void settled().then(() => {
        current.startMs = performance.now() - began;
      });
      /** The key-downs whose frame has not been seen, and the frame they were sent under. */
      let keysAt: number[] = [];
      let frameAtKey: Uint8Array | undefined;
      const timed = (call: () => void): void => {
        const sent = performance.now();
        call();
        void settled().then(() => current.replies.push(performance.now() - sent));
      };
      return {
        keyDown(key, nowMs) {
          if (keysAt.length === 0) frameAtKey = session.frame();
          keysAt.push(performance.now());
          timed(() => session.keyDown(key, nowMs));
        },
        keyUp: (key, nowMs) => timed(() => session.keyUp(key, nowMs)),
        advance: (nowMs) => timed(() => session.advance(nowMs)),
        wake: () => session.wake(),
        frame() {
          const frame = session.frame();
          if (keysAt.length > 0 && frame !== frameAtKey) {
            const seen = performance.now();
            for (const at of keysAt) current.keyToFrame.push(seen - at);
            keysAt = [];
          }
          return frame;
        },
        drain: () => session.drain(),
        get failure() {
          return session.failure;
        },
        dispose() {
          sessions.delete(session);
          session.dispose();
        },
      };
    },
  };
}

/**
 * The extra games in the menu: those of the ticked box whose id no installed game has. Two games
 * cannot share an id (the phone refuses, and their scores are one record), so an installed
 * package takes the extra game's place until it is removed: the example `2048.nokia-game.json`
 * then plays in the sandbox where the built-in 2048 was, with the same top score.
 */
function extraGames(): RecordedGame[] {
  if (!extra?.checked) return [];
  return EXTRA_GAMES.filter((game) => !installed.some((each) => each.id === game.manifest.id));
}

const replaced = (id: string): boolean =>
  extra?.checked === true && EXTRA_GAMES.some((game) => game.manifest.id === id);

function games(): GameModule[] {
  return [...extraGames(), ...installed.map((game) => game.module)].map(tracked);
}

function showList(): void {
  if (list === undefined) return;
  list.replaceChildren(
    ...installed.map((game) => {
      const item = html<HTMLLIElement>(
        `<li><span></span> <button type="button">Remove</button></li>`,
      );
      item.querySelector("span")!.textContent =
        `${game.name} (${game.id}), from ${game.source}${game.saved ? "" : ", not saved"}${
          replaced(game.id) ? ", in place of the extra game" : ""
        }`;
      item.querySelector("button")!.addEventListener("click", () => void remove(game.id));
      return item;
    }),
  );
  if (installed.length === 0) list.append(html(`<li>No user games installed.</li>`));
}

/** Loads a package into the sandbox. Throws for a package the sandbox or the phone refuses. */
async function load(text: string, source: string, saved: boolean): Promise<InstalledGame> {
  sandbox ??= createGameSandbox();
  const module = await sandbox.install(text);
  const { id, name } = module.manifest;
  // The phone would refuse to start with it: say why here instead.
  const problems = validateStockGame(module.manifest);
  if (problems.length > 0) throw new Error(problems.join(" "));
  return { id, name, source, module, saved };
}

async function install(text: string, source: string): Promise<void> {
  say(`Installing from ${source}…`);
  const began = performance.now();
  let game: InstalledGame;
  try {
    game = await load(text, source, true);
  } catch (cause) {
    say(`Not installed: ${message(cause)}`, true);
    return;
  }
  const took = performance.now() - began;
  const record: StoredGame = { id: game.id, source, text, installedAt: Date.now() };
  const saved = await storeGame(record).then(
    () => true,
    () => false,
  );
  // The same id again is a new version of the game: it takes the old one's place.
  installed = [...installed.filter((each) => each.id !== game.id), { ...game, saved }];
  const size = `${(text.length / 1e6).toFixed(text.length < 1e5 ? 3 : 1)} MB`;
  say(
    `Installed ${game.name} (${size}) in ${ms(took)} ms.${
      replaced(game.id)
        ? ` It has the id of the extra game "${game.id}" and takes its place in the menu until it is removed.`
        : ""
    }${saved ? "" : " It could not be saved: it stays until the page reloads."}`,
    !saved,
  );
  showList();
  host?.restart();
}

async function remove(id: string): Promise<void> {
  installed = installed.filter((game) => game.id !== id);
  await forgetGame(id).catch(() => {});
  say(`Removed ${id}.`);
  showList();
  host?.restart();
}

/** The packages kept from earlier visits, in their order; one that no longer loads is reported. */
async function restore(): Promise<void> {
  const began = performance.now();
  const stored = await storedGames();
  if (stored.length === 0) return;
  const games = `${stored.length} installed game${stored.length === 1 ? "" : "s"}`;
  say(`Loading ${games}…`);
  const failures: string[] = [];
  for (const { id, source, text } of stored) {
    try {
      const game = await load(text, source, true);
      // One installed meanwhile (the same id) is the newer.
      if (!installed.some((each) => each.id === game.id)) installed = [...installed, game];
    } catch (cause) {
      failures.push(`${id}: ${message(cause)}`);
    }
  }
  if (failures.length > 0) say(`Not loaded: ${failures.join("; ")}`, true);
  else say(`Loaded ${games} from IndexedDB in ${ms(performance.now() - began)} ms.`);
  showList();
  host?.restart();
}

/**
 * The last session as `game-replay 1` text, in the box and on the clipboard. `recording` plays
 * the logged keys again through the module, which must answer at once: a game in the page does,
 * a sandboxed one does not.
 */
async function copyReplay(): Promise<void> {
  if (lastPlayed === undefined) {
    say("No replay: no game has been played since the page loaded.", true);
    return;
  }
  const { name, replay } = lastPlayed;
  if (replay === undefined) {
    say(`No replay: ${name} runs in the sandbox, and Copy replay serves the extra games.`, true);
    return;
  }
  let text: string | undefined;
  try {
    text = replay();
  } catch (cause) {
    say(`No replay of ${name}: ${message(cause)}`, true);
    return;
  }
  if (text === undefined || replayBox === undefined) return;
  replayBox.value = text;
  replayBox.hidden = false;
  const copied = await navigator.clipboard.writeText(text).then(
    () => true,
    () => false,
  );
  say(
    copied
      ? `Copied the replay of the last ${name} session; it is also in the box.`
      : `The clipboard refused: the replay of the last ${name} session is in the box.`,
  );
}

async function runSelfTest(): Promise<void> {
  selfTest = "running";
  try {
    sandbox ??= createGameSandbox();
    const report = await sandbox.selfTest();
    const probes = Object.entries(report.probes).map(([probe, result]) => `${probe} ${result}`);
    selfTest = `${report.ok ? "ok" : "FAILED"} (${probes.join(", ")})`;
  } catch (cause) {
    selfTest = `FAILED (${message(cause)})`;
  }
  host?.refreshStatus();
}

export const gamesPanel: DemoPanel = {
  name: "games",
  plan: 28,
  mount(slots, demo) {
    host = demo;
    const root = html(`
      <div class="games">
        <label class="check">
          <input id="extra-games" type="checkbox" checked />
          <span id="extra-games-label"></span>
        </label>
        <label>
          <span>Install game… (a <code>nokia-game 1</code> package file)</span>
          <input id="game-file" type="file" accept=".json,application/json" />
        </label>
        <form id="game-url-form">
          <label>
            Install from a URL (this page fetches it, never the game)
            <input id="game-url" autocomplete="off" spellcheck="false"
              placeholder="/games/doom.nokia-game.json" />
          </label>
          <button type="submit">Install from URL</button>
        </form>
        <ul id="installed-games" class="installed-games" aria-label="Installed games"></ul>
        <div class="buttons">
          <button id="copy-replay" type="button">Copy replay</button>
          <button id="sandbox-self-test" type="button">Sandbox self-test</button>
        </div>
        <p id="games-note" class="note" role="alert"></p>
        <textarea id="game-replay" class="game-replay" readonly hidden rows="6"
          aria-label="Replay of the last session"></textarea>
        <p id="games-timing" class="note"></p>
        <p class="note">
          Games appear in Menu › Games after Pairs II. A user game runs in a sandboxed worker with
          no network; the self-test checks that this browser denies it. Installed packages are
          kept in this page's IndexedDB and survive Erase EEPROM. Any change restarts the phone.
          An installed game with an extra game's id takes its place. Copy replay gives the last
          session of an extra game as <code>game-replay 1</code> text: saved as
          <code>packages/nokia-games/goldens/2048/&lt;name&gt;.input.txt</code>, it becomes a
          golden.
          Files copied with <code>vp run @hellotimber/nokia-os#demo-game &lt;file&gt;</code> are
          served under <code>/games/</code>.
        </p>
      </div>`);
    extra = byId<HTMLInputElement>(root, "extra-games");
    const names = EXTRA_GAMES.map((game) => game.manifest.name).join(", ");
    byId(root, "extra-games-label").textContent = `Extra games (${names}; restarts the phone)`;
    extra.addEventListener("change", () => {
      showList();
      demo.restart();
    });
    list = byId<HTMLUListElement>(root, "installed-games");
    note = byId<HTMLParagraphElement>(root, "games-note");
    timingLine = byId<HTMLParagraphElement>(root, "games-timing");
    replayBox = byId<HTMLTextAreaElement>(root, "game-replay");
    byId(root, "copy-replay").addEventListener("click", () => void copyReplay());

    const file = byId<HTMLInputElement>(root, "game-file");
    file.addEventListener("change", () => {
      const chosen = file.files?.[0];
      if (chosen === undefined) return;
      void chosen
        .text()
        .then((text) => install(text, `file ${chosen.name}`))
        .finally(() => {
          file.value = "";
        });
    });
    const url = byId<HTMLInputElement>(root, "game-url");
    byId<HTMLFormElement>(root, "game-url-form").addEventListener("submit", (event) => {
      event.preventDefault();
      const address = url.value.trim() || url.placeholder;
      say(`Fetching ${address}…`);
      fetch(address)
        .then((response) => {
          if (!response.ok) throw new Error(`${response.status} ${response.statusText}`);
          return response.text();
        })
        .then(
          (text) => install(text, address),
          (cause: unknown) => say(`Not fetched: ${address}: ${message(cause)}`, true),
        );
    });
    byId(root, "sandbox-self-test").addEventListener("click", () => void runSelfTest());

    showList();
    slots.wideControl(root);
    restore().catch((cause: unknown) => say(`Installed games not read: ${message(cause)}`, true));
  },
  config: () => ({ games: games() }),
  beforeRestart() {
    for (const session of sessions) session.dispose();
    sessions.clear();
  },
  frame(nowMs) {
    if (timingLine === undefined || nowMs - timingShown < 500) return;
    timingShown = nowMs;
    const text = timingText();
    if (timingLine.textContent !== text) timingLine.textContent = text;
  },
  status: () =>
    `games: ${
      [
        ...extraGames().map((game) => game.manifest.id),
        ...installed.map((game) => `${game.id} (sandbox)`),
      ].join(", ") || "none"
    } · sandbox self-test: ${selfTest}`,
};
