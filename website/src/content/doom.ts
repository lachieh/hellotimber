import localGameUrls from "virtual:local-game-packages";
import type { PackagedGameSection } from "./section";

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
          { label: "Select", value: "New game: the middle key (Enter)" },
          { label: "2 4 6 8", value: "Walk and turn" },
          { label: "5", value: "Fire" },
          { label: "0", value: "Open doors" },
          { label: "C", value: "Pause and back (Esc or Backspace)" },
        ],
      } as const satisfies PackagedGameSection);
