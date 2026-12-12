import packageUrl from "@heywood.dev/nokia-games/examples/2048.nokia-game.json?url";
import { manifest } from "@heywood.dev/nokia-games/examples/2048.nokia-game.json";
import { directions, keyboardGuide } from "./keyboard-guide";
import type { PackagedGameSection } from "../sections/section";

export const GAME_2048 = {
  kind: "phone",
  id: "2048",
  label: "2048",
  route: "/games/2048",
  packageUrl,
  summary: "Slide and merge matching tiles to make a 2048 tile.",
  description: "Play 2048 on the Nokia 3310 with a 4×4 or 3×3 board.",
  specs: [
    { label: "Game", value: "2048" },
    { label: "Boards", value: "4×4 or 3×3" },
  ],
  guide: [
    { label: "Select", value: "New game: the middle key" },
    { label: "2 4 6 8", value: "Slide tiles up, left, right, down" },
    { label: "C", value: "Pause and back" },
    ...keyboardGuide(manifest.keyboard, [
      ...directions,
      ["navi", "Select or pause"],
      ["c", "Pause and back"],
    ]),
  ],
} as const satisfies PackagedGameSection;
