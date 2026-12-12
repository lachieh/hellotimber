// An SDK game's splash (plan 28 D2): its menu animation, played when its level is entered with
// Select. The manifest's steps over its packed frames, as the stock splashes play (`splash.ts`
// in nokia-kit): the game menu follows the last step, and any key skips to it.
import type { PhoneKey } from "@heywood.dev/phone-core";
import { decodeBase64, type GameSplash } from "@heywood.dev/nokia-games-sdk";
import {
  gameFrame,
  type GameFrameModel,
} from "@heywood.dev/nokia-kit/ui/display/widgets/game-frame";
import {
  StockFlowApplication,
  type Flow,
  type Widget,
} from "@heywood.dev/nokia-kit/ui/widgets/flow";

class SdkSplashWidget implements Widget {
  readonly #frames: readonly GameFrameModel[];
  readonly #steps: GameSplash["steps"];
  #step = 0;
  /** How long the current step has shown. */
  #elapsed = 0;

  constructor(frames: readonly GameFrameModel[], steps: GameSplash["steps"]) {
    this.#frames = frames;
    this.#steps = steps;
  }

  render(): GameFrameModel {
    return this.#frames[this.#steps[this.#step]!.frame]!;
  }

  tick(dtMs: number, flow: Flow): void {
    this.#elapsed += dtMs;
    while (this.#elapsed >= this.#steps[this.#step]!.ms) {
      this.#elapsed -= this.#steps[this.#step]!.ms;
      if (this.#step === this.#steps.length - 1) {
        flow.back();
        return;
      }
      this.#step++;
    }
  }

  onKey(_key: PhoneKey, flow: Flow): void {
    flow.back();
  }
}

/** A game level's `intro` (phone-core `SubmenuOptions.intro`): the splash, then the game menu. */
export function sdkSplashIntro(id: string, splash: GameSplash): StockFlowApplication {
  // Decoded once: the frames are the manifest's, already checked to be 504 bytes each.
  const frames = splash.frames.map((frame) => gameFrame(decodeBase64(frame)));
  return new StockFlowApplication(id, () => new SdkSplashWidget(frames, splash.steps));
}
