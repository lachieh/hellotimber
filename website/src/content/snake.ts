import type { PhoneSection } from "./section";

export const SNAKE = {
  kind: "phone",
  id: "snake",
  label: "Snake",
  route: "/snake",
  summary: "Snake II, as it shipped on the 3310, then 2048 and Doom.",
  description: "Play Snake II, 2048 and Doom on a working Nokia 3310.",
  specs: [
    { label: "Games", value: "Snake II, 2048, Doom" },
    { label: "Snake II level", value: "5" },
    { label: "Snake II to beat", value: "4032" },
  ],
  guide: [
    { label: "Select", value: "Pick a game, then New game: the middle key (Enter)" },
    { label: "2 4 6 8", value: "Snake II and 2048: up, left, right, down. Doom: walk and turn" },
    { label: "5 0", value: "Doom: fire, and open doors" },
    { label: "C", value: "Pause and back (Esc or Backspace)" },
  ],
} as const satisfies PhoneSection;
