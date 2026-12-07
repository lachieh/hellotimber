import type { GamesSection } from "./section";
import { SNAKE } from "./snake";

const ENTRIES = [SNAKE] as const;

export const GAMES = {
  kind: "games",
  id: "games",
  label: "Games",
  route: "/games",
  summary: "Games for the Nokia 3310.",
  description: "Play Nokia 3310 games on the portfolio phone.",
  specs: [
    { label: "Handset", value: "Nokia 3310" },
    { label: "Games", value: String(ENTRIES.length) },
  ],
  entries: ENTRIES,
} as const satisfies GamesSection;
