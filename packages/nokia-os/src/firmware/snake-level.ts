export const SNAKE_LEVEL = {
  key: "games/snake/level",
  min: 1,
  max: 9,
} as const;

export function isSnakeLevel(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= SNAKE_LEVEL.min &&
    value <= SNAKE_LEVEL.max
  );
}
