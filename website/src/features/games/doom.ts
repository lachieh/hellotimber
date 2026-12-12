import localGameUrls, { keyboards } from "virtual:local-game-packages";
import { keyboardGuide } from "./keyboard-guide";
import type { PackagedGameSection } from "../sections/section";

// Vite serves the source filename in dev and adds a hash in the production build.
const packageUrl = localGameUrls.find((url) => /\/doom\.nokia-game(?:-[\w-]+)?\.json$/.test(url));

export const DOOM =
  packageUrl === undefined
    ? undefined
    : ({
        kind: "phone",
        id: "doom",
        label: "DOOM",
        route: "/games/doom",
        packageUrl,
        summary: "Play Doom’s shareware episode on the Nokia 3310.",
        description: "Play the original Doom shareware episode on the Nokia 3310.",
        specs: [
          { label: "Game", value: "DOOM" },
          { label: "Episode", value: "Knee-Deep in the Dead" },
        ],
        guide: [
          { label: "Select", value: "New game: the middle key" },
          { label: "2 4 6 8", value: "Walk and turn" },
          { label: "5", value: "Fire" },
          { label: "0", value: "Open doors" },
          { label: "1 3", value: "Sidestep" },
          { label: "▲ ▼", value: "Cycle weapons" },
          { label: "*", value: "Automap" },
          { label: "C", value: "Pause and back" },
          ...keyboardGuide(keyboards.doom, [
            ["2", "Walk forward"],
            ["8", "Walk backward"],
            ["4", "Turn left"],
            ["6", "Turn right"],
            ["1", "Sidestep left"],
            ["3", "Sidestep right"],
            ["5", "Fire"],
            ["0", "Open doors and use switches"],
            ["up", "Previous weapon"],
            ["down", "Next weapon"],
            ["*", "Automap"],
            ["navi", "Select or pause"],
            ["c", "Pause and back"],
          ]),
        ],
      } as const satisfies PackagedGameSection);
