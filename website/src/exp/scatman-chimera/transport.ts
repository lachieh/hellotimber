// Plays the song: the rendered mix from one buffer, on the audio clock the stage reads.
import { DURATION_S } from "./score";

/** How far ahead of "now" playback is scheduled, so its first sample isn't late. */
const START_AHEAD_S = 0.06;

export class Transport {
  readonly duration = DURATION_S;
  readonly #ctx: AudioContext;
  readonly #mix: AudioBuffer;
  #source: AudioBufferSourceNode | undefined;
  /** The context time song time `#from` plays at, while playing. */
  #startedAt = 0;
  /** Song time playback started from, or rests at. */
  #from = 0;
  #epoch = 0;
  #listeners = new Set<() => void>();

  private constructor(ctx: AudioContext, mix: AudioBuffer) {
    this.#ctx = ctx;
    this.#mix = mix;
  }

  /** Fetch and decode the mix. Call from a user gesture: it opens the audio context. */
  static async load(url: string): Promise<Transport> {
    const ctx = new AudioContext();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return new Transport(ctx, await ctx.decodeAudioData(await response.arrayBuffer()));
  }

  get playing(): boolean {
    return this.#source !== undefined;
  }

  /** Song time, seconds: what is coming out of the speakers now. */
  get time(): number {
    if (this.#source === undefined) return this.#from;
    const heard = this.#ctx.currentTime - (this.#ctx.outputLatency || 0);
    return Math.min(this.duration, Math.max(0, this.#from + heard - this.#startedAt));
  }

  /** Counts the jumps in time (a seek, a restart from the top). */
  get epoch(): number {
    return this.#epoch;
  }

  /** Called when playback starts, stops or jumps. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  play(): void {
    if (this.#source !== undefined) return;
    void this.#ctx.resume();
    if (this.#from >= this.duration - 0.05) {
      this.#from = 0;
      this.#epoch += 1;
    }
    const when = this.#ctx.currentTime + START_AHEAD_S;
    const source = this.#ctx.createBufferSource();
    source.buffer = this.#mix;
    source.connect(this.#ctx.destination);
    source.start(when, this.#from);
    source.onended = () => {
      if (this.#source === source) this.#rest(this.duration);
    };
    this.#source = source;
    this.#startedAt = when;
    this.#emit();
  }

  pause(): void {
    if (this.#source !== undefined) this.#rest(this.time);
  }

  toggle(): void {
    if (this.playing) this.pause();
    else this.play();
  }

  seek(t: number): void {
    const playing = this.playing;
    this.#epoch += 1;
    this.#rest(Math.min(this.duration, Math.max(0, t)));
    if (playing) this.play();
  }

  close(): void {
    this.#rest(0);
    this.#listeners.clear();
    void this.#ctx.close();
  }

  #rest(at: number): void {
    const source = this.#source;
    this.#source = undefined;
    this.#from = at;
    if (source !== undefined) {
      source.onended = null;
      source.stop();
    }
    this.#emit();
  }

  #emit(): void {
    for (const listener of this.#listeners) listener();
  }
}
