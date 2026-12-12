import { SNAKE_KEYBOARD } from "@hellotimber/nokia-os";
import { directions, keyboardGuide } from "./keyboard-guide";
import type { GameSection } from "../sections/section";

export const SNAKE = {
  kind: "phone",
  id: "snake",
  label: "Snake",
  route: "/games/snake",
  summary: "Snake II, as it shipped on the 3310.",
  description: "Play Snake II on a working Nokia 3310.",
  specs: [
    { label: "Game", value: "Snake II" },
    { label: "Level", value: "5" },
    { label: "To beat", value: "4032" },
  ],
  guide: [
    { label: "Select", value: "New game: the middle key" },
    { label: "2 4 6 8", value: "Steer up, left, right, down" },
    { label: "C", value: "Pause and back" },
    ...keyboardGuide(SNAKE_KEYBOARD, [
      ...directions,
      ["1", "Turn left or up"],
      ["3", "Turn right or up"],
      ["7", "Turn left or down"],
      ["9", "Turn right or down"],
      ["*", "Turn anticlockwise"],
      ["#", "Turn clockwise"],
      ["navi", "Select or pause"],
      ["c", "Pause and back"],
    ]),
  ],
} as const satisfies GameSection;
