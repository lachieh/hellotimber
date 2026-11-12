// Plays the song: every performer's stem at once, each where the mix puts it, on the audio clock
// the stage reads. A stem can be turned off.
import { DURATION_S, MIX } from "./score";

/** How far ahead of "now" playback is scheduled, so its first sample isn't late. */
const START_AHEAD_S = 0.06;
/** A voice turned on or off fades over about this long (s), so it does not click. */
const FADE_S = 0.02;

interface Stem {
  readonly buffer: AudioBuffer;
  /** On or off. */
  readonly gate: GainNode;
}

export class Transport {
  readonly duration = DURATION_S;
  readonly #ctx: AudioContext;
  readonly #stems: ReadonlyMap<string, Stem>;
  #sources: AudioBufferSourceNode[] = [];
  /** The context time song time `#from` plays at, while playing. */
  #startedAt = 0;
  /** Song time playback started from, or rests at. */
  #from = 0;
  #listeners = new Set<() => void>();

  private constructor(ctx: AudioContext, buffers: ReadonlyMap<string, AudioBuffer>) {
    this.#ctx = ctx;
    const stems = new Map<string, Stem>();
    for (const [id, buffer] of buffers) {
      const gate = ctx.createGain();
      // A stem is rendered at its level in the mix, in the middle; the panner takes 3 dB off a
      // sound in the middle, which the mix does not.
      const place = ctx.createGain();
      place.gain.value = Math.SQRT2;
      const pan = ctx.createStereoPanner();
      pan.pan.value = MIX[id]?.pan ?? 0;
      gate.connect(place).connect(pan).connect(ctx.destination);
      stems.set(id, { buffer, gate });
    }
    this.#stems = stems;
  }

  /** Fetch and decode the stems of `ids` (`url` gives each one's address). Call from a user
   *  gesture: it opens the audio context. */
  static async load(ids: readonly string[], url: (id: string) => string): Promise<Transport> {
    const ctx = new AudioContext();
    const buffers = await Promise.all(
      ids.map(async (id) => {
        const response = await fetch(url(id));
        if (!response.ok) throw new Error(`${url(id)}: ${response.status}`);
        return [id, await ctx.decodeAudioData(await response.arrayBuffer())] as const;
      }),
    );
    return new Transport(ctx, new Map(buffers));
  }

  get playing(): boolean {
    return this.#sources.length > 0;
  }

  /** Song time, seconds: what is coming out of the speakers now. */
  get time(): number {
    if (!this.playing) return this.#from;
    const heard = this.#ctx.currentTime - (this.#ctx.outputLatency || 0);
    return Math.min(this.duration, Math.max(0, this.#from + heard - this.#startedAt));
  }

  /** Called when playback starts, stops or jumps. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  /** Turn the voice `id` on or off. */
  voice(id: string, on: boolean): void {
    this.#stems.get(id)?.gate.gain.setTargetAtTime(on ? 1 : 0, this.#ctx.currentTime, FADE_S / 3);
  }

  play(): void {
    if (this.playing) return;
    void this.#ctx.resume();
    if (this.#from >= this.duration - 0.05) this.#from = 0;
    const when = this.#ctx.currentTime + START_AHEAD_S;
    const sources = [...this.#stems.values()].map(({ buffer, gate }) => {
      const source = this.#ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(gate);
      source.start(when, this.#from);
      return source;
    });
    // The stems are one length: when the first ends, the song has.
    sources[0]!.onended = () => {
      if (this.#sources === sources) this.#rest(this.duration);
    };
    this.#sources = sources;
    this.#startedAt = when;
    this.#emit();
  }

  pause(): void {
    if (this.playing) this.#rest(this.time);
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number): void {
    const playing = this.playing;
    this.#rest(Math.min(this.duration, Math.max(0, t)));
    if (playing) this.play();
  }

  close(): void {
    this.#rest(0);
    this.#listeners.clear();
    void this.#ctx.close();
  }

  #rest(at: number): void {
    const sources = this.#sources;
    this.#sources = [];
    this.#from = at;
    for (const source of sources) {
      source.onended = null;
      source.stop();
    }
    this.#emit();
  }

  #emit(): void {
    for (const listener of this.#listeners) listener();
  }
}
