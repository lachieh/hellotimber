// Plays the song: the band's rendered mix from one buffer, and the phone's riff live, a square
// oscillator switched note by note on the same audio clock, as the handset's buzzer would be.
import { PRE_ROLL_S, SYNC_CLICK_S } from "./score/render";
import { DURATION_S, PHONE_MIX, riffPlays } from "./score/score";

/** How far ahead of "now" playback is scheduled, so its first sample isn't late. */
const START_AHEAD_S = 0.06;

/**
 * Where the song's time 0 is in a decoded `band.mp3`, in seconds: the pre-roll's click marks
 * `SYNC_CLICK_S`, wherever the decoder's own delay put it.
 */
export function songStart(samples: Float32Array, sampleRate: number): number {
  const search = Math.min(samples.length, Math.round((PRE_ROLL_S + 0.1) * sampleRate));
  let click = 0;
  for (let i = 1; i < search; i++) {
    if (Math.abs(samples[i]!) > Math.abs(samples[click]!)) click = i;
  }
  return click / sampleRate - SYNC_CLICK_S + PRE_ROLL_S;
}

export class Transport {
  readonly duration = DURATION_S;
  readonly #ctx: AudioContext;
  readonly #band: AudioBuffer;
  /** The band's time 0 in the buffer. */
  readonly #zero: number;
  readonly #buzzer: OscillatorNode;
  readonly #buzzerGain: GainNode;
  readonly #buzzerLevel: number;
  #source: AudioBufferSourceNode | undefined;
  /** The context time song time `#from` plays at, while playing. */
  #startedAt = 0;
  /** Song time playback started from, or rests at. */
  #from = 0;
  #listeners = new Set<() => void>();

  private constructor(ctx: AudioContext, band: AudioBuffer, master: number) {
    this.#ctx = ctx;
    this.#band = band;
    this.#zero = songStart(band.getChannelData(0), band.sampleRate);
    this.#buzzer = ctx.createOscillator();
    this.#buzzer.type = "square";
    this.#buzzerGain = ctx.createGain();
    this.#buzzerGain.gain.value = 0;
    const pan = ctx.createStereoPanner();
    pan.pan.value = PHONE_MIX.pan;
    this.#buzzer.connect(this.#buzzerGain).connect(pan).connect(ctx.destination);
    this.#buzzer.start();
    // The offline mix pans at unity in the centre; a panner node is 3 dB under that.
    this.#buzzerLevel = PHONE_MIX.gain * master * Math.SQRT2;
  }

  /** Fetch and decode the band. Call from a user gesture: it opens the audio context. */
  static async load(url: string, master: number): Promise<Transport> {
    const ctx = new AudioContext();
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const band = await ctx.decodeAudioData(await response.arrayBuffer());
    return new Transport(ctx, band, master);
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

  /** Called when playback starts, stops or jumps. */
  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  play(): void {
    if (this.#source !== undefined) return;
    void this.#ctx.resume();
    if (this.#from >= this.duration - 0.05) this.#from = 0;
    const when = this.#ctx.currentTime + START_AHEAD_S;
    const source = this.#ctx.createBufferSource();
    source.buffer = this.#band;
    source.connect(this.#ctx.destination);
    source.start(when, this.#zero + this.#from);
    source.onended = () => {
      if (this.#source !== source) return;
      this.#rest(this.duration);
    };
    this.#source = source;
    this.#startedAt = when;
    this.#scheduleBuzzer(when);
    this.#emit();
  }

  pause(): void {
    if (this.#source === undefined) return;
    this.#rest(this.time);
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
    const source = this.#source;
    this.#source = undefined;
    this.#from = at;
    if (source !== undefined) {
      source.onended = null;
      source.stop();
    }
    const gain = this.#buzzerGain.gain;
    gain.cancelScheduledValues(0);
    gain.setValueAtTime(0, this.#ctx.currentTime);
    this.#buzzer.frequency.cancelScheduledValues(0);
    this.#emit();
  }

  /** Every riff note still to come, on the audio clock: song time `#from` sounds at `when`. */
  #scheduleBuzzer(when: number): void {
    const { frequency } = this.#buzzer;
    const gain = this.#buzzerGain.gain;
    for (const note of riffPlays()) {
      if (note.off <= this.#from) continue;
      const on = when + Math.max(0, note.t - this.#from);
      frequency.setValueAtTime(note.hz, on);
      gain.setValueAtTime(this.#buzzerLevel, on);
      gain.setValueAtTime(0, when + note.off - this.#from);
    }
  }

  #emit(): void {
    for (const listener of this.#listeners) listener();
  }
}
