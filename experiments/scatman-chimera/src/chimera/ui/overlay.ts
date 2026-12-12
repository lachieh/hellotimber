/**
 * heywood.dev: `OverlayFn` as CHIMERA's `src/ui/components/AnatomyView.tsx` declares it, without
 * the component around it.
 */
import type { HumanArtic, HumanFrame } from "../wasm/types.ts";
import type { VoiceModel } from "./analysis.ts";
import type { FaceView } from "./render/anatomy.ts";

/** drawn over the face each frame, before the glow (Sing and Speak write the words at the mouth) */
export type OverlayFn = (ctx: CanvasRenderingContext2D, r: FaceView, m: VoiceModel, f: HumanFrame, a: HumanArtic, size: { w: number; h: number; dt: number }) => void;
