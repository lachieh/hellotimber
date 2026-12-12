// The screens ManualVsGolden compares: each as recreated from screenshots in August and as the real firmware
// drew it (its golden), with the pixels where they differ.
import { parseGolden } from "@hellotimber/nokia-os/golden-format";
import { MANUAL_SCREENS } from "./manual-screens";

export const LCD_WIDTH = 84;
export const LCD_HEIGHT = 48;

export interface Comparison {
  readonly id: string;
  readonly label: string;
  readonly golden: string;
  readonly manual: Uint8Array;
  /** The golden's text, loaded when the comparison mounts. */
  readonly load: () => Promise<string>;
}

const text = (module: Promise<{ default: string }>) => module.then((loaded) => loaded.default);

function pixelsOf(rows: readonly string[]): Uint8Array {
  return Uint8Array.from(rows.join(""), (cell) => (cell === "#" ? 1 : 0));
}

export const COMPARISONS: readonly Comparison[] = [
  {
    id: "menu-messages",
    label: "Messages menu",
    golden: "menu/02-messages",
    manual: pixelsOf(MANUAL_SCREENS["menu-messages"]),
    load: () => text(import("@hellotimber/nokia-os/goldens/menu/02-messages.lcd.txt?raw")),
  },
  {
    id: "standby",
    label: "Standby",
    golden: "standby/standby",
    manual: pixelsOf(MANUAL_SCREENS.standby),
    load: () => text(import("@hellotimber/nokia-os/goldens/standby/standby.lcd.txt?raw")),
  },
];

/** The golden's (first) frame. */
export function goldenPixels(source: string, file: string): Uint8Array {
  return parseGolden(source, file).images[0]!.pixels;
}

/** Lit where the two frames differ, and how many pixels that is. */
export function difference(a: Uint8Array, b: Uint8Array): { pixels: Uint8Array; count: number } {
  const pixels = a.map((pixel, index) => (pixel === b[index] ? 0 : 1));
  return { pixels, count: pixels.reduce((sum, pixel) => sum + pixel, 0) };
}
