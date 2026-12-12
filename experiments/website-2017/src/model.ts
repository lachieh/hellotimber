export interface Settings2017 {
  density: number;
  minRadius: number;
  maxRadius: number;
  falloff: number;
  easing: number;
  speed: number;
  background: string;
  circleColor: string;
  textColor: string;
  text: string;
  textSize: number;
}

export const DEFAULT_2017: Readonly<Settings2017> = Object.freeze({
  density: 1,
  minRadius: 0,
  maxRadius: 75,
  falloff: 300,
  easing: 2,
  speed: 1,
  background: "#0000ff",
  circleColor: "#ffffff",
  textColor: "#0000ff",
  text: "Ht",
  textSize: 200,
});

export interface Circle {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

export function circleCount(width: number, height: number, density: number): number {
  return Math.round((Math.sqrt(width * height) / 2.5) * density);
}

export function circleRadius(distance: number, settings: Settings2017): number {
  const t = Math.max(0, 1 - distance / settings.falloff);
  // The original ease-in-out quadratic is a spatial falloff, rather than a time tween.
  const swell = t < 0.5 ? (2 * t) ** settings.easing / 2 : 1 - (2 * (1 - t)) ** settings.easing / 2;
  return settings.minRadius + swell * (settings.maxRadius - settings.minRadius);
}

export function advanceCircle(
  circle: Circle,
  width: number,
  height: number,
  settings: Settings2017,
  elapsedMs: number,
): void {
  const frames = (elapsedMs / (1000 / 60)) * settings.speed;
  circle.x += circle.dx * frames;
  circle.y += circle.dy * frames;
  const margin = settings.maxRadius;
  if (circle.x > width + margin) circle.x = -margin;
  if (circle.y > height + margin) circle.y = -margin;
  if (circle.x < -margin) circle.x = width + margin;
  if (circle.y < -margin) circle.y = height + margin;
}
