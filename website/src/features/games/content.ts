import { GAME_2048 } from "./2048";
import { DOOM } from "./doom";
import type { GamesSection, PackagedGameSection } from "../sections/section";
import { SNAKE } from "./snake";

const ENTRIES = [SNAKE, GAME_2048, ...(DOOM ? [DOOM] : [])] as const satisfies readonly [
  typeof SNAKE,
  ...PackagedGameSection[],
];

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
