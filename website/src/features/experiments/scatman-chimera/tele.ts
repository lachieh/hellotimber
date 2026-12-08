// Each voice's recorded telemetry (public/exp/scatman-chimera/tele.json, from tools/chimera-band),
// replayed as the messages CHIMERA's live engine posts, so its 3D head moves and lights exactly
// as the engine did for the sound.
import type { TelemetryMessage } from "./chimera/worklet/protocol.ts";

export interface TeleFile {
  /** Frames per second. */
  readonly rate: number;
  readonly frames: number;
  /** The scalars a frame stores after its 17 articulators, in order. */
  readonly scalars: readonly string[];
  /** Points of the glottal area's scope a frame ends with. */
  readonly scope: number;
  readonly parts: Readonly<Record<string, TelePart>>;
}

interface TelePart {
  /** Sections of the pharynx and of the mouth. */
  readonly nPh: number;
  readonly nOr: number;
  /** Per stored value, its lowest and highest over the song. */
  readonly min: readonly number[];
  readonly max: readonly number[];
  /** Frame after frame, one byte per value, base64. */
  readonly data: string;
}

const N_ARTIC = 17;
const BODIES = {
  male: { female: 0, child: 0 },
  female: { female: 1, child: 0 },
  child: { female: 0, child: 1 },
} as const;

export class TeleTrack {
  readonly #rate: number;
  readonly #part: TelePart;
  readonly #bytes: Uint8Array;
  readonly #values: number;
  readonly #scalars: readonly string[];
  readonly #scope: number;
  readonly #body: (typeof BODIES)[keyof typeof BODIES];

  constructor(file: TeleFile, id: string, body: keyof typeof BODIES) {
    const part = file.parts[id];
    if (part === undefined) throw new Error(`No telemetry for ${id}.`);
    this.#rate = file.rate;
    this.#part = part;
    this.#bytes = Uint8Array.from(atob(part.data), (c) => c.charCodeAt(0));
    this.#scalars = file.scalars;
    this.#scope = file.scope;
    // Per frame: the articulators, the scalars, then an area, a pressure and a flow per section.
    this.#values = N_ARTIC + file.scalars.length + 3 * (part.nPh + part.nOr) + file.scope;
    if (this.#bytes.length % this.#values !== 0) {
      throw new Error(`The telemetry for ${id} is not a whole number of frames.`);
    }
    this.#body = BODIES[body];
  }

  /** The telemetry at `t` seconds: the articulators eased between the two frames around it, the
   *  rest from the nearer one. */
  message(t: number, beatStep: number): TelemetryMessage {
    const { nPh, nOr, min, max } = this.#part;
    const frames = this.#bytes.length / this.#values;
    const at = Math.min(Math.max(t * this.#rate, 0), frames - 1);
    const before = Math.floor(at);
    const after = Math.min(before + 1, frames - 1);
    const near = Math.round(at);
    const value = (frame: number, k: number) =>
      min[k]! + ((max[k]! - min[k]!) * this.#bytes[frame * this.#values + k]!) / 255;
    let k = 0;
    const artic = new Float32Array(N_ARTIC);
    for (let i = 0; i < N_ARTIC; i++, k++) {
      artic[i] = value(before, k) + (value(after, k) - value(before, k)) * (at - before);
    }
    const scalar: Record<string, number> = {};
    for (const name of this.#scalars) scalar[name] = value(near, k++);
    const take = (n: number, decode: (x: number) => number = (x) => x) => {
      const out = new Float32Array(n);
      for (let i = 0; i < n; i++) out[i] = decode(value(near, k++));
      return out;
    };
    const phAreas = take(nPh);
    const orAreas = take(nOr);
    // Stored as its square root, so a byte keeps the quiet end.
    const pressureRms = take(nPh + nOr, (x) => x * x);
    const flow = take(nPh + nOr);
    const glottalArea = take(this.#scope);
    return {
      type: "telemetry",
      t: {
        artic,
        phAreas,
        orAreas,
        phLen: scalar.phLen!,
        orLen: scalar.orLen!,
        pressureRms,
        flow,
        velumPort: scalar.velumPort!,
        glottalArea,
        glottalFlow: new Float32Array(this.#scope),
        f0: scalar.f0!,
        voicing: scalar.voicing!,
        pLung: scalar.pLung!,
        outRms: scalar.outRms!,
        // Stored as log10(1 + level).
        noiseLevel: 10 ** scalar.noiseLog! - 1,
        noiseNode: Math.round(scalar.noiseNode!),
        gate: scalar.gate!,
        clock: t,
        active: [],
      },
      load: 0,
      body: this.#body,
      nPh,
      nOr,
      beatStep,
    };
  }
}
