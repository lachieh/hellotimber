// The playtest page (plan 34): the built package on a canvas, with a keypad and the sounder as a
// square wave. Build the package first: `vp run @heywood.dev/nokia-doom#build`.
import { unpackFrame, type GameKey } from "@heywood.dev/nokia-games-sdk";
import packageUrl from "../dist/doom.nokia-game.json?url";
import type { FromWorker, ToWorker } from "./worker.ts";

const INK = [0x43, 0x52, 0x3d] as const;
const CLEAR = [0xc7, 0xf0, 0xd8] as const;
const WIDTH = 84;
const HEIGHT = 48;

/** The phone's keys, with what each does in Doom (plan 34 D8). */
const KEYPAD: readonly (readonly [GameKey, string])[] = [
  ["1", "strafe ←"],
  ["2", "forward"],
  ["3", "strafe →"],
  ["4", "turn ←"],
  ["5", "fire"],
  ["6", "turn →"],
  ["7", ""],
  ["8", "back"],
  ["9", ""],
  ["*", "map"],
  ["0", "use"],
  ["#", "weapon"],
];

const KEYBOARD: Readonly<Record<string, GameKey>> = {
  ArrowUp: "2",
  ArrowDown: "8",
  ArrowLeft: "4",
  ArrowRight: "6",
  a: "1",
  d: "3",
  " ": "5",
  e: "0",
  Enter: "0",
  m: "*",
  "[": "up",
  "]": "down",
  "0": "0",
  "1": "1",
  "2": "2",
  "3": "3",
  "4": "4",
  "5": "5",
  "6": "6",
  "7": "7",
  "8": "8",
  "9": "9",
  "*": "*",
  "#": "#",
};

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = byId<HTMLCanvasElement>("lcd");
const status = byId<HTMLParagraphElement>("status");
const startButton = byId<HTMLButtonElement>("start");
const pauseButton = byId<HTMLButtonElement>("pause");
const levelSelect = byId<HTMLSelectElement>("level");
const mapSelect = byId<HTMLSelectElement>("map");
const soundBox = byId<HTMLInputElement>("sound");
const keypad = byId<HTMLDivElement>("keypad");

for (let map = 0; map < 9; map++) mapSelect.add(new Option(`E1M${map + 1}`, String(map)));

const context = canvas.getContext("2d")!;
const image = context.createImageData(WIDTH, HEIGHT);

function paint(frame: Uint8Array): void {
  const pixels = unpackFrame(frame);
  for (let i = 0; i < pixels.length; i++) {
    const colour = pixels[i] ? INK : CLEAR;
    image.data.set([colour[0], colour[1], colour[2], 255], i * 4);
  }
  context.putImageData(image, 0, 0);
}

// --- sound: one square voice, a new cue replacing the one playing --------------------------------

let audio: AudioContext | undefined;
let voice: OscillatorNode | undefined;

function play(notes: readonly { readonly hz: number; readonly ms: number }[]): void {
  if (!audio || !soundBox.checked) return;
  voice?.stop();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = "square";
  gain.gain.value = 0.06;
  oscillator.connect(gain).connect(audio.destination);
  let at = audio.currentTime;
  for (const note of notes) {
    oscillator.frequency.setValueAtTime(note.hz, at);
    at += note.ms / 1000;
  }
  oscillator.start();
  oscillator.stop(at);
  voice = oscillator;
}

// --- the worker --------------------------------------------------------------------------------

const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
const send = (message: ToWorker) => worker.postMessage(message);
let playing = false;
let paused = false;

worker.onmessage = (event: MessageEvent<FromWorker>) => {
  const message = event.data;
  if (message.type === "loaded") {
    status.textContent = `Loaded in ${message.ms} ms. Press New game.`;
    startButton.disabled = false;
  } else if (message.type === "frame") {
    paint(message.frame);
  } else if (message.type === "failure") {
    playing = false;
    status.textContent = `Failed: ${message.message}`;
  } else {
    for (const effect of message.effects) {
      if (effect.kind === "sound" && typeof effect.sound === "object") play(effect.sound.notes);
      if (effect.kind === "over") {
        playing = false;
        pauseButton.disabled = true;
        status.textContent = `Game over. Score: ${effect.score ?? "none"} (monsters killed).`;
      }
    }
  }
};

fetch(packageUrl)
  .then((response) => {
    if (!response.ok) throw new Error(`${response.status} for the package: run the build first`);
    return response.json();
  })
  .then((data: unknown) => send({ type: "load", package: data }))
  .catch((error: unknown) => {
    status.textContent = `Failed: ${error instanceof Error ? error.message : String(error)}`;
  });

function setPaused(next: boolean): void {
  if (!playing) return;
  paused = next;
  pauseButton.textContent = paused ? "Continue" : "Pause";
  status.textContent = paused ? "Paused." : "Playing.";
  send({ type: "pause", paused });
}

startButton.addEventListener("click", () => {
  audio ??= new AudioContext();
  void audio.resume();
  playing = true;
  paused = false;
  pauseButton.disabled = false;
  pauseButton.textContent = "Pause";
  status.textContent = "Playing.";
  send({
    type: "start",
    level: Number(levelSelect.value),
    map: Number(mapSelect.value),
    seed: (Math.random() * 2 ** 32) >>> 0,
  });
  startButton.blur();
});
pauseButton.addEventListener("click", () => setPaused(!paused));

// --- keys --------------------------------------------------------------------------------------

const held = new Set<GameKey>();
const buttons = new Map<GameKey, HTMLButtonElement>();

function key(down: boolean, name: GameKey): void {
  if (down === held.has(name)) return;
  if (down) held.add(name);
  else held.delete(name);
  buttons.get(name)?.classList.toggle("down", down);
  send({ type: "key", down, key: name });
}

function bind(button: HTMLButtonElement, name: GameKey): void {
  buttons.set(name, button);
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    key(true, name);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"] as const) {
    button.addEventListener(type, () => key(false, name));
  }
  button.addEventListener("contextmenu", (event) => event.preventDefault());
}

for (const [name, label] of KEYPAD) {
  const button = document.createElement("button");
  button.type = "button";
  button.append(name);
  const small = document.createElement("small");
  small.textContent = label || " ";
  button.append(small);
  keypad.append(button);
  bind(button, name);
}
for (const button of document.querySelectorAll<HTMLButtonElement>("button[data-key]")) {
  bind(button, button.dataset.key as GameKey);
}

window.addEventListener("keydown", (event) => {
  if (event.key === "p" && !event.repeat) return setPaused(!paused);
  const name = KEYBOARD[event.key];
  if (name === undefined || event.metaKey || event.ctrlKey || event.altKey) return;
  event.preventDefault();
  if (!event.repeat) key(true, name);
});
window.addEventListener("keyup", (event) => {
  const name = KEYBOARD[event.key];
  if (name !== undefined) key(false, name);
});
window.addEventListener("blur", () => {
  // A copy: releasing a key removes it from `held`.
  const names = Array.from(held);
  for (const name of names) key(false, name);
});
