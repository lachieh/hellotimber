# chimera-band

Renders a plan of timed events on [CHIMERA](https://github.com/jamesondh/chimera-vocal-synth)
voices: one WAV stem per performer, the tracks and telemetry that animate them, and a report of
what came out.
The engine is a git dependency pinned to a commit (`Cargo.toml`), so the same plan always renders
the same samples.

The website's two Scatman experiments are its callers (`website/scripts/scatman/render.ts`,
`website/scripts/scatman-chimera/render.ts`), but the tool knows nothing about them: a plan is
any piece of music as absolute times.

```sh
cargo run --release -- plan.json out/
```

Needs a Rust toolchain (edition 2024). Writes into `out/`:

- `<id>.wav` per part: mono, 32-bit float, 48 kHz, all `duration` long.
- `tracks.json`: `{ rate, frames, parts: { <id>: { <channel>: { min, max, data } } } }`. `data`
  is base64, one byte per frame (60 a second): the value's place between `min` and `max`. A human
  part has `jaw`, `lipAp`, `lipProt`, `lipWidth`, `tbX`, `tbY`, `ttY`, `velum`, `f0`, `voicing`
  and `level`; a creature has its parameters, `gate` and `level`.
- `tele.json`: each human voice's telemetry thirty times a second, enough to replay it on
  CHIMERA's own 3D head: `{ rate, frames, scalars, scope, parts: { <id>: { nPh, nOr, min, max,
data } } }`. A frame is one byte per value (its place between that value's `min` and `max`):
  the 17 articulators, the `scalars` (`f0`, `voicing`, `pLung`, `outRms`, `noiseLog` =
  log10(1 + noise level), `noiseNode`, `gate`, `velumPort`, `phLen`, `orLen`), then per section
  of the pharynx and mouth (`nPh + nOr`) its area, the square root of its pressure RMS and its
  flow, then `scope` points of the glottal area.
- `report.json`: per part, its peak and RMS; `notes` (the pitch each sung note, hum or probe came
  out at, in Hz and in cents from the pitch asked for; `hz` 0 means no pitch was found, null that
  the note was too short to measure); `hits` (how many ms after its time each beatbox sound
  started).

## The plan

```json
{
  "duration": 12.5,
  "parts": [
    {
      "kind": "voice",
      "id": "lead",
      "body": "male",
      "vibrato": 15,
      "source": { "roughness": 0.25 },
      "phrases": [[{ "t": 1.0, "dur": 0.4, "midi": 53, "ipa": "bɑp" }]]
    },
    {
      "kind": "beatbox",
      "id": "drums",
      "body": "male",
      "hits": [{ "t": 1.0, "sound": "B", "accent": 1.3 }]
    },
    {
      "kind": "creature",
      "id": "bird",
      "creature": "songbird",
      "events": [
        { "t": 0.98, "params": { "pitch": 2093 } },
        { "t": 1.0, "gate": 1 },
        { "t": 1.2, "gate": 0 }
      ],
      "probes": [{ "t": 1.0, "dur": 0.2, "hz": 2093 }]
    }
  ]
}
```

- **voice**: `body` is `male`, `female` or `child`. Each phrase is one breath, sung legato: a
  note's vowel lands on its `t` and lasts until the next note's (the last for its `dur`). `ipa`
  is one syllable; `"~"` holds the previous vowel at a new pitch. `source` overrides the engine's
  singing defaults (`pressure`, `tension`, `breathiness`, `roughness`, …). A note's `bend` sings
  it that many semitones off `midi` (a voice glides into a short note and stops short of it, so
  a score can aim past); the report still measures against `midi`.
- **beatbox**: `sound` is one of the engine's beatbox symbols (`B` kick, `Pf` snare, `t` hat,
  `tss` open hat, `kch` crash, `K` rimshot, `^K` inward snare, `!` click, `P!` lip pop, `m` hum
  with a MIDI `note`). One part is one throat: sounds that overlap spoil each other. `nudge`
  sounds a hit that many seconds later than the engine would place it; the report still measures
  against `t`.
- **creature**: `songbird`, `seal`, `alligator` or `elephant`. An event sets `gate`, `params` (by
  the creature's parameter keys) or starts one of its `call`s. `probes` are stretches whose pitch
  the report measures: a creature's sounding pitch is not always the one it was set to.

Unknown fields are ignored, so a plan can carry what its other readers need (a syllable's
spelling, say).
