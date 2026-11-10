//! `chimera-band <plan.json> <outdir>`: render a plan of timed events on CHIMERA voices.
//!
//! A plan is one piece of music as absolute times (seconds from the start of every stem), one
//! part per performer:
//!  - `voice`: a human body singing phrases of notes, each note a syllable in IPA;
//!  - `beatbox`: a human body making beatbox sounds at hit times;
//!  - `creature`: a creature's gate, parameters and calls over time.
//!
//! Writes `<id>.wav` per part (mono 32-bit float, 48 kHz, all the same length), `tracks.json`
//! (what each performer's body did, to animate it in sync), `tele.json` (each human voice's
//! telemetry over time, enough to replay it on CHIMERA's own 3D head) and `report.json` (levels,
//! and the pitch each sung note came out at). See the README for the formats.

use chimera::analysis::pitch::{YinOpts, yin_pitch};
use chimera::anatomy::human::{ArticKey, BODY_CHILD, BODY_FEMALE, BODY_MALE, BodyMix, HumanBody};
use chimera::control::beat_player::BeatPlayer;
use chimera::control::score::{Gesture, Label};
use chimera::creatures::{CreatureVoice, creature_by_id};
use chimera::phonetics::Syllable;
use chimera::phonetics::beatbox::{BASS_NOTE, BeatStep, beat_ready, beat_sound};
use chimera::phonetics::ipa::tokenize_ipa;
use chimera::phonetics::sing::{SongOptions, SungNote, midi_to_hz, plan_song};
use chimera::phonetics::syllables::syllabify_segments;
use chimera::voice::human_voice::{HumanVoice, SourcePatch, VoiceTelemetry};
use serde::Deserialize;
use serde_json::{Map, Value, json};
use std::collections::{BTreeMap, VecDeque};
use std::process::ExitCode;

/// The rate of every stem.
const FS: f64 = 48000.0;
/// Track frames per second: frame i is the performer's state at i / TRACK_RATE s.
const TRACK_RATE: usize = 60;
const HOP: usize = FS as usize / TRACK_RATE;
/// Gestures join a voice's score this long before they start: its score has a fixed capacity,
/// so a whole song cannot be scheduled at once.
const SCHEDULE_AHEAD: f64 = 0.5;
/// A voice's telemetry is kept every this many track frames: 30 a second.
const TELE_EVERY: usize = 2;
/// The telemetry's scalars, in the order a frame stores them after the articulators.
const TELE_SCALARS: [&str; 10] = ["f0", "voicing", "pLung", "outRms", "noiseLog", "noiseNode", "gate", "velumPort", "phLen", "orLen"];
/// Points kept of the glottal area's 256-point scope (every 8th).
const TELE_SCOPE: usize = 32;
/// A melisma note's syllable: it holds the previous note's vowel at a new pitch.
const MELISMA: &str = "~";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Plan {
    /// length of every stem (s)
    duration: f64,
    parts: Vec<Part>,
}

#[derive(Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum Part {
    Voice(VoicePart),
    Beatbox(BeatboxPart),
    Creature(CreaturePart),
}

impl Part {
    fn id(&self) -> &str {
        match self {
            Part::Voice(p) => &p.id,
            Part::Beatbox(p) => &p.id,
            Part::Creature(p) => &p.id,
        }
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct VoicePart {
    id: String,
    /// `male`, `female` or `child`
    body: String,
    /// vibrato depth on held vowels (cents)
    #[serde(default)]
    vibrato: f64,
    /// the voice's source settings over the singing defaults (pressure, tension, roughness, …)
    #[serde(default)]
    source: SourcePatch,
    /// Each phrase is sung in one breath, legato: a note lasts until the next one starts, and
    /// the last for its `dur`.
    phrases: Vec<Vec<Note>>,
}

#[derive(Deserialize)]
struct Note {
    /// when the note's vowel lands (s); its onset consonants come before
    t: f64,
    /// length (s); only the last note of a phrase uses it
    dur: f64,
    midi: f64,
    /// one syllable in IPA, or "~" to hold the previous vowel
    ipa: String,
    /// Sing this many semitones off `midi`: a voice glides into a short note and stops short of
    /// it, so the score can aim past. The report still measures against `midi`.
    #[serde(default)]
    bend: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct BeatboxPart {
    id: String,
    body: String,
    hits: Vec<Hit>,
}

/// A stretch of a stem expected to sound a pitch, measured into the report.
#[derive(Deserialize)]
struct Probe {
    t: f64,
    dur: f64,
    hz: f64,
}

#[derive(Deserialize)]
struct Hit {
    /// when the sound's acoustic hit lands (s)
    t: f64,
    /// a beatbox symbol: B, t, tss, Pf, K, ^K, !, P!, kch, m
    sound: String,
    /// how long a sustained sound may last (s)
    len: Option<f64>,
    /// MIDI note of a hum
    note: Option<f64>,
    /// loudness, 0.5..1.5
    accent: Option<f64>,
    /// Sound this much later than the engine would place it (s). The engine's own latency for a
    /// sound is measured at its default accent; the report still measures against `t`.
    #[serde(default)]
    nudge: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct CreaturePart {
    id: String,
    /// `songbird`, `seal`, `alligator` or `elephant`
    creature: String,
    events: Vec<CreatureEvent>,
    /// pitches to measure (a creature's sounding pitch is not always the one it was set to)
    #[serde(default)]
    probes: Vec<Probe>,
}

#[derive(Deserialize)]
struct CreatureEvent {
    t: f64,
    gate: Option<f64>,
    /// parameters by key, set at `t` (the creature smooths them)
    #[serde(default)]
    params: BTreeMap<String, f64>,
    /// one of the creature's calls, started at `t`
    call: Option<String>,
    /// the call's pitch (Hz), over its own
    pitch: Option<f64>,
    amp: Option<f64>,
}

/// The pitch a stretch of a stem came out at.
struct NoteReport {
    t: f64,
    /// how long the note sounds (s): for a sung note, its vowel
    len: f64,
    /// the pitch asked for (Hz)
    target: f64,
    /// the pitch measured (Hz; 0 if none was found)
    hz: f64,
    aperiodicity: f64,
}

/// How far from its time a beatbox hit sounded.
struct HitReport {
    t: f64,
    sound: String,
    /// onset minus the hit's time (ms): the first sample at a quarter of the hit's peak
    late_ms: f64,
    peak: f64,
}

/// A human voice's telemetry over time: what CHIMERA's head needs to move and light as the
/// voice did.
struct Tele {
    n_ph: usize,
    n_or: usize,
    /// Per kept frame: the 17 articulators, `TELE_SCALARS`, the pharynx's and the mouth's areas,
    /// the square root of the pressure RMS and the flow at each of their sections, and the
    /// glottal area's scope.
    frames: Vec<Vec<f32>>,
}

struct Rendered {
    id: String,
    audio: Vec<f32>,
    /// a human part's telemetry
    tele: Option<Tele>,
    /// named tracks, one value per frame
    channels: Vec<(String, Vec<f32>)>,
    notes: Vec<NoteReport>,
    hits: Vec<HitReport>,
}

fn body(name: &str) -> Result<(HumanBody, BodyMix), String> {
    match name {
        "male" => Ok((BODY_MALE, BodyMix::MALE)),
        "female" => Ok((BODY_FEMALE, BodyMix::FEMALE)),
        "child" => Ok((BODY_CHILD, BodyMix::CHILD)),
        _ => Err(format!("unknown body {name:?}; have male, female, child")),
    }
}

/// One sung syllable from IPA (`bɑp`), or a melisma of `prev`.
fn syllable(ipa: &str, prev: Option<&Syllable>) -> Result<Syllable, String> {
    if ipa == MELISMA {
        let prev = prev.ok_or("a phrase cannot start with a melisma (\"~\")")?;
        return Ok(Syllable { text: MELISMA.into(), onset: vec![], nucleus: prev.nucleus.clone(), coda: vec![], melisma: Some(true), word_end: true, phrase_end: false });
    }
    let mut parts = syllabify_segments(&tokenize_ipa(ipa));
    if parts.len() != 1 {
        return Err(format!("{ipa:?} is {} syllables; a note takes one", parts.len()));
    }
    let s = parts.remove(0);
    Ok(Syllable { text: ipa.into(), onset: s.onset, nucleus: s.nucleus, coda: s.coda, melisma: None, word_end: true, phrase_end: false })
}

/// When a set of gestures first moves anything.
fn first_motion(gestures: &[Gesture]) -> f64 {
    gestures.iter().fold(f64::INFINITY, |t, g| t.min(g.t0 - g.ramp_in))
}

fn rms(x: &[f32]) -> f32 {
    if x.is_empty() {
        return 0.0;
    }
    (x.iter().map(|&s| (s as f64) * (s as f64)).sum::<f64>() / x.len() as f64).sqrt() as f32
}

/// The articulators the tracks keep: enough to draw a mouth.
const TRACKED: [(ArticKey, &str); 8] = [
    (ArticKey::Jaw, "jaw"),
    (ArticKey::LipAp, "lipAp"),
    (ArticKey::LipProt, "lipProt"),
    (ArticKey::LipWidth, "lipWidth"),
    (ArticKey::TbX, "tbX"),
    (ArticKey::TbY, "tbY"),
    (ArticKey::TtY, "ttY"),
    (ArticKey::Velum, "velum"),
];

/// One frame of telemetry, as `Tele::frames` holds it.
fn tele_frame(t: &VoiceTelemetry) -> Vec<f32> {
    let mut out = t.artic.clone();
    // The noise level spans orders of magnitude and is read by its logarithm; pressure by its
    // level: both are stored compressed, so a byte keeps their quiet end.
    out.extend([t.f0, t.voicing, t.p_lung, t.out_rms, (1.0 + t.noise_level.max(0.0)).log10(), t.noise_node as f64, t.gate, t.velum_port, t.ph_len, t.or_len].map(|x| x as f32));
    out.extend_from_slice(&t.ph_areas);
    out.extend_from_slice(&t.or_areas);
    out.extend(t.pressure_rms.iter().map(|p| p.max(0.0).sqrt()));
    out.extend_from_slice(&t.flow);
    let step = t.glottal_area.len() / TELE_SCOPE;
    out.extend((0..TELE_SCOPE).map(|i| t.glottal_area[i * step]));
    out
}

/// Render a human voice hop by hop, scheduling `pending` (sorted by first motion) as its time
/// comes, and recording the articulators, pitch, voicing and level per frame, and the whole
/// telemetry every `TELE_EVERY`th.
fn render_human(v: &mut HumanVoice, mut pending: VecDeque<Vec<Gesture>>, n: usize) -> Result<(Vec<f32>, Vec<(String, Vec<f32>)>, Tele), String> {
    let mut kept = Tele { n_ph: 0, n_or: 0, frames: Vec::new() };
    let mut audio = vec![0f32; n];
    let mut artic: Vec<Vec<f32>> = TRACKED.iter().map(|_| Vec::new()).collect();
    let (mut level, mut f0, mut voicing) = (Vec::new(), Vec::new(), Vec::new());
    let mut tele = VoiceTelemetry::default();
    for (hop, chunk) in audio.chunks_mut(HOP).enumerate() {
        // the state at the frame's time, before its hop sounds
        for (track, (key, _)) in artic.iter_mut().zip(TRACKED) {
            track.push(v.artic.x.get(key) as f32);
        }

        v.telemetry(&mut tele);
        if hop % TELE_EVERY == 0 {
            (kept.n_ph, kept.n_or) = (tele.ph_areas.len(), tele.or_areas.len());
            kept.frames.push(tele_frame(&tele));
        }
        f0.push(tele.f0 as f32);
        voicing.push(tele.voicing as f32);
        while pending.front().is_some_and(|g| first_motion(g) <= v.clock + SCHEDULE_AHEAD) {
            v.schedule(&pending.pop_front().unwrap());
        }
        v.render(chunk);
        level.push(rms(chunk));
    }
    if v.score.dropped > 0 {
        return Err(format!("the voice's score was full: {} gestures dropped", v.score.dropped));
    }
    let mut channels: Vec<(String, Vec<f32>)> = TRACKED.iter().zip(artic).map(|((_, name), t)| (name.to_string(), t)).collect();
    channels.push(("f0".into(), f0));
    channels.push(("voicing".into(), voicing));
    channels.push(("level".into(), level));
    Ok((audio, channels, kept))
}

fn by_first_motion(mut sets: Vec<Vec<Gesture>>) -> VecDeque<Vec<Gesture>> {
    sets.sort_by(|a, b| first_motion(a).total_cmp(&first_motion(b)));
    sets.into()
}

fn render_voice(p: &VoicePart, n: usize) -> Result<Rendered, String> {
    let (b, mix) = body(&p.body)?;
    let first = p.phrases.iter().flatten().next().ok_or("a voice part needs a note")?;
    let mut v = HumanVoice::new(FS, b, 2);
    // the engine's singing defaults (its `render notes`), then the part's own settings
    let mut source = SourcePatch { f0: Some(midi_to_hz(first.midi)), voiced: Some(true), pressure: Some(9.0), tension: Some(0.55), ..Default::default() };
    source.merge(&p.source);
    v.set_source(&source);

    let mut plans = Vec::new();
    let mut sung: Vec<(f64, f64, f64)> = Vec::new(); // each note's vowel as planned: (start, length, midi)
    for phrase in &p.phrases {
        let mut notes: Vec<SungNote> = Vec::new();
        for (i, note) in phrase.iter().enumerate() {
            let len = phrase.get(i + 1).map_or(note.dur, |next| next.t - note.t);
            if !(len > 0.0) {
                return Err(format!("the note at {} s has no length", note.t));
            }
            let syl = syllable(&note.ipa, notes.last().map(|n| &n.syl)).map_err(|e| format!("note at {} s: {e}", note.t))?;
            notes.push(SungNote { midi: note.midi + note.bend, beats: len, syl });
        }
        let Some(start) = phrase.first() else { continue };
        // at 60 bpm a beat is a second, so the notes' lengths are their beats
        let plan = plan_song(&notes, &SongOptions { body: mix, bpm: 60.0, t0: start.t, vibrato: p.vibrato });
        if first_motion(&plan.gestures) < 0.0 {
            return Err(format!("the phrase at {} s starts before the stem does", start.t));
        }
        // a note's vowel: the planned vowel segments from its beat to the next note's
        for (i, note) in phrase.iter().enumerate() {
            let until = phrase.get(i + 1).map_or(f64::INFINITY, |next| next.t);
            let vowels = plan.segments.iter().filter(|s| s.kind == "vowel" && s.t0 >= note.t - 0.03 && s.t0 < until - 0.03);
            let (from, to) = vowels.fold((f64::INFINITY, 0f64), |(a, b), s| (a.min(s.t0), b.max(s.t1)));
            if to > from {
                sung.push((from, to - from, note.midi));
            }
        }
        plans.push(plan.gestures);
    }
    let (audio, channels, tele) = render_human(&mut v, by_first_motion(plans), n)?;
    let notes = sung.iter().map(|&(t, len, midi)| measure(&audio, t, len, midi_to_hz(midi)).unwrap_or(NoteReport { t, len, target: midi_to_hz(midi), hz: f64::NAN, aperiodicity: f64::NAN })).collect();
    Ok(Rendered { id: p.id.clone(), audio, tele: Some(tele), channels, notes, hits: Vec::new() })
}

/// The pitch a note came out at: YIN over the middle of it. Notes too short for a frame are
/// skipped.
fn measure(audio: &[f32], t: f64, len: f64, target: f64) -> Option<NoteReport> {
    let want = ((len * 0.7 * FS) as usize).min((8.0 * FS / target) as usize).max(4096.min((len * 0.7 * FS) as usize));
    let centre = ((t + len * 0.55) * FS) as usize;
    let start = centre.checked_sub(want / 2)?;
    // YIN needs more than two periods of its lowest pitch
    if want as f64 <= 2.2 * FS / (target / 1.5) || start + want > audio.len() {
        return None;
    }
    let frame: Vec<f64> = audio[start..start + want].iter().map(|&x| x as f64).collect();
    let est = yin_pitch(&frame, FS, YinOpts { min_f0: Some(target / 1.5), max_f0: Some(target * 1.5), ..Default::default() });
    Some(NoteReport { t, len, target, hz: est.f0, aperiodicity: est.aperiodicity })
}

fn render_beatbox(p: &BeatboxPart, n: usize) -> Result<Rendered, String> {
    let (b, mix) = body(&p.body)?;
    // the beatboxer's ready posture and breath, as the engine's own beat renders set them
    let mut v = HumanVoice::new(FS, b, 2);
    v.set_articulation(&beat_ready(mix), None);
    v.set_source(&SourcePatch { f0: Some(100.0), voiced: Some(true), pressure: Some(8.0), ..Default::default() });
    v.set_gate(0.0);
    let mut player = BeatPlayer::new();
    player.body = mix;
    let mut sets = Vec::new();
    for hit in &p.hits {
        if beat_sound(&hit.sound).is_none() {
            return Err(format!("unknown beatbox sound {:?}", hit.sound));
        }
        let step = BeatStep { id: Label::new(&hit.sound), note: hit.note, accent: hit.accent };
        let mut gestures = Vec::new();
        player.gestures(&step, hit.t + hit.nudge, hit.len.unwrap_or(0.11), &mut gestures);
        if first_motion(&gestures) < 0.0 {
            return Err(format!("the {} at {} s starts before the stem does", hit.sound, hit.t));
        }
        sets.push(gestures);
    }
    let (audio, channels, tele) = render_human(&mut v, by_first_motion(sets), n)?;
    let hums = p.hits.iter().filter(|h| h.sound == "m");
    let notes = hums.filter_map(|h| measure(&audio, h.t, h.len.unwrap_or(0.11), midi_to_hz(h.note.unwrap_or(BASS_NOTE)))).collect();
    let hits = p.hits.iter().filter_map(|h| onset(&audio, h)).collect();
    Ok(Rendered { id: p.id.clone(), audio, tele: Some(tele), channels, notes, hits })
}

/// Where a hit sounded: its peak within [t - 30 ms, t + 80 ms], and the first sample from
/// t - 40 ms that reaches a quarter of it (the engine's own measure of a beat sound's onset).
fn onset(audio: &[f32], hit: &Hit) -> Option<HitReport> {
    let at = |t: f64| ((t * FS).round().max(0.0) as usize).min(audio.len());
    let window = &audio[at(hit.t - 0.03)..at(hit.t + 0.08)];
    let peak = window.iter().fold(0f32, |p, x| p.max(x.abs()));
    let from = at(hit.t - 0.04);
    let first = audio[from..at(hit.t + 0.08)].iter().position(|x| x.abs() > 0.25 * peak)?;
    Some(HitReport { t: hit.t, sound: hit.sound.clone(), late_ms: ((from + first) as f64 / FS - hit.t) * 1000.0, peak: peak as f64 })
}

fn render_creature(p: &CreaturePart, n: usize) -> Result<Rendered, String> {
    let def = creature_by_id(&p.creature).ok_or_else(|| format!("unknown creature {:?}", p.creature))?;
    let mut events: Vec<&CreatureEvent> = p.events.iter().collect();
    events.sort_by(|a, b| a.t.total_cmp(&b.t));
    for e in &events {
        for key in e.params.keys() {
            def.param_index(key).ok_or_else(|| format!("the {} has no parameter {key:?}", def.id))?;
        }
        if let Some(call) = &e.call {
            def.call_index(call).ok_or_else(|| format!("the {} has no call {call:?}", def.id))?;
        }
    }
    let mut v = CreatureVoice::new(def, FS, &[]);
    v.set_gate(0.0);
    let mut audio = vec![0f32; n];
    let mut params: Vec<Vec<f32>> = def.params.iter().map(|_| Vec::new()).collect();
    let (mut level, mut gate) = (Vec::new(), Vec::new());
    let mut next = 0;
    let mut pos = 0;
    while pos < n {
        // events land on the sample they are timed at
        while next < events.len() && (events[next].t * FS).round() as usize <= pos {
            let e = events[next];
            next += 1;
            let set: Vec<(usize, f64)> = e.params.iter().map(|(k, x)| (def.param_index(k).unwrap(), *x)).collect();
            v.set_params(&set);
            if let Some(g) = e.gate {
                v.set_gate(g);
            }
            if let Some(call) = &e.call {
                v.play_call_id(call, e.pitch, e.amp.unwrap_or(1.0));
            }
        }
        if pos % HOP == 0 {
            for (track, x) in params.iter_mut().zip(v.values()) {
                track.push(*x as f32);
            }
            gate.push(v.gate as f32);
        }
        let frame_end = (pos / HOP + 1) * HOP;
        let event_at = events.get(next).map_or(n, |e| (e.t * FS).round() as usize);
        let end = n.min(frame_end).min(event_at.max(pos + 1));
        v.render(&mut audio[pos..end]);
        pos = end;
        if pos % HOP == 0 || pos == n {
            let start = (pos - 1) / HOP * HOP;
            level.push(rms(&audio[start..pos]));
        }
    }
    let mut channels: Vec<(String, Vec<f32>)> = def.params.iter().zip(params).map(|(d, t)| (d.key.to_string(), t)).collect();
    channels.push(("gate".into(), gate));
    channels.push(("level".into(), level));
    let notes = p.probes.iter().filter_map(|probe| measure(&audio, probe.t, probe.dur, probe.hz)).collect();
    Ok(Rendered { id: p.id.clone(), audio, tele: None, channels, notes, hits: Vec::new() })
}

fn render(part: &Part, n: usize) -> Result<Rendered, String> {
    let r = match part {
        Part::Voice(p) => render_voice(p, n),
        Part::Beatbox(p) => render_beatbox(p, n),
        Part::Creature(p) => render_creature(p, n),
    }
    .map_err(|e| format!("{}: {e}", part.id()))?;
    if r.audio.iter().any(|x| !x.is_finite()) {
        return Err(format!("{}: the render is not finite", part.id()));
    }
    Ok(r)
}

/// Mono 32-bit float WAV.
fn write_wav(path: &str, x: &[f32]) -> std::io::Result<()> {
    let data = (x.len() * 4) as u32;
    let mut b = Vec::with_capacity(44 + x.len() * 4);
    b.extend_from_slice(b"RIFF");
    b.extend_from_slice(&(36 + data).to_le_bytes());
    b.extend_from_slice(b"WAVEfmt ");
    b.extend_from_slice(&16u32.to_le_bytes());
    b.extend_from_slice(&3u16.to_le_bytes()); // IEEE float
    b.extend_from_slice(&1u16.to_le_bytes());
    b.extend_from_slice(&(FS as u32).to_le_bytes());
    b.extend_from_slice(&(FS as u32 * 4).to_le_bytes());
    b.extend_from_slice(&4u16.to_le_bytes());
    b.extend_from_slice(&32u16.to_le_bytes());
    b.extend_from_slice(b"data");
    b.extend_from_slice(&data.to_le_bytes());
    for s in x {
        b.extend_from_slice(&s.to_le_bytes());
    }
    std::fs::write(path, b)
}

fn base64(bytes: &[u8]) -> String {
    const ALPHABET: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(bytes.len().div_ceil(3) * 4);
    for chunk in bytes.chunks(3) {
        let n = (chunk[0] as u32) << 16 | (*chunk.get(1).unwrap_or(&0) as u32) << 8 | *chunk.get(2).unwrap_or(&0) as u32;
        for (i, shift) in [18, 12, 6, 0].into_iter().enumerate() {
            out.push(if i <= chunk.len() { ALPHABET[(n >> shift & 63) as usize] as char } else { '=' });
        }
    }
    out
}

/// A track as bytes: each value's place between the track's `min` and `max`, 0..255.
fn track_json(values: &[f32]) -> Value {
    let min = values.iter().copied().fold(f32::INFINITY, f32::min);
    let max = values.iter().copied().fold(f32::NEG_INFINITY, f32::max);
    let span = if max > min { max - min } else { 1.0 };
    let bytes: Vec<u8> = values.iter().map(|x| ((x - min) / span * 255.0).round() as u8).collect();
    json!({ "min": min, "max": max, "data": base64(&bytes) })
}

/// A voice's telemetry as bytes: each value between its own lowest and highest over the song,
/// 0..255, frame after frame.
fn tele_json(tele: &Tele) -> Value {
    let values = tele.frames.first().map_or(0, Vec::len);
    let mut min = vec![f32::INFINITY; values];
    let mut max = vec![f32::NEG_INFINITY; values];
    for frame in &tele.frames {
        for (k, x) in frame.iter().enumerate() {
            min[k] = min[k].min(*x);
            max[k] = max[k].max(*x);
        }
    }
    let mut bytes = Vec::with_capacity(values * tele.frames.len());
    for frame in &tele.frames {
        for (k, x) in frame.iter().enumerate() {
            let span = max[k] - min[k];
            bytes.push(if span > 0.0 { ((x - min[k]) / span * 255.0).round() as u8 } else { 0 });
        }
    }
    json!({ "nPh": tele.n_ph, "nOr": tele.n_or, "min": min, "max": max, "data": base64(&bytes) })
}

fn run(args: &[String]) -> Result<(), String> {
    let [plan_path, out_dir] = args else {
        return Err("usage: chimera-band <plan.json> <outdir>".into());
    };
    let text = std::fs::read_to_string(plan_path).map_err(|e| format!("{plan_path}: {e}"))?;
    let plan: Plan = serde_json::from_str(&text).map_err(|e| format!("{plan_path}: {e}"))?;
    let frames = (plan.duration * TRACK_RATE as f64).ceil() as usize;
    let n = frames * HOP;
    chimera::init();
    std::fs::create_dir_all(out_dir).map_err(|e| format!("{out_dir}: {e}"))?;

    // one thread per performer: they share nothing
    let rendered: Vec<Result<Rendered, String>> = std::thread::scope(|s| {
        let handles: Vec<_> = plan.parts.iter().map(|part| s.spawn(move || render(part, n))).collect();
        handles.into_iter().map(|h| h.join().unwrap_or_else(|_| Err("a render thread panicked".into()))).collect()
    });

    let mut tracks = Map::new();
    let mut teles = Map::new();
    let mut report = Vec::new();
    for r in rendered {
        let r = r?;
        let path = format!("{out_dir}/{}.wav", r.id);
        write_wav(&path, &r.audio).map_err(|e| format!("{path}: {e}"))?;
        let peak = r.audio.iter().fold(0f32, |p, x| p.max(x.abs()));
        let notes: Vec<Value> = r
            .notes
            .iter()
            .map(|m| {
                // `hz` 0: no pitch found; null: the note was too short to measure
                let cents = if m.hz > 0.0 { Some((1200.0 * (m.hz / m.target).log2() * 10.0).round() / 10.0) } else { None };
                let round = |x: f64, k: f64| if x.is_finite() { Some((x * k).round() / k) } else { None };
                json!({ "t": round(m.t, 1000.0), "ms": (m.len * 1000.0).round(), "target": round(m.target, 100.0), "hz": round(m.hz, 100.0), "cents": cents, "aperiodicity": round(m.aperiodicity, 100.0) })
            })
            .collect();
        let hits: Vec<Value> = r.hits.iter().map(|h| json!({ "t": h.t, "sound": h.sound, "lateMs": (h.late_ms * 10.0).round() / 10.0, "peak": (h.peak * 1000.0).round() / 1000.0 })).collect();
        println!("{}: peak {peak:.3}, rms {:.4}, {} notes measured", r.id, rms(&r.audio), notes.len());
        report.push(json!({ "id": r.id, "peak": peak, "rms": rms(&r.audio), "notes": notes, "hits": hits }));
        if let Some(tele) = &r.tele {
            teles.insert(r.id.clone(), tele_json(tele));
        }
        let channels: Map<String, Value> = r.channels.iter().map(|(name, values)| (name.clone(), track_json(values))).collect();
        tracks.insert(r.id, Value::Object(channels));
    }
    let write = |name: &str, value: Value| {
        let path = format!("{out_dir}/{name}");
        std::fs::write(&path, value.to_string()).map_err(|e| format!("{path}: {e}"))
    };
    write("tracks.json", json!({ "rate": TRACK_RATE, "frames": frames, "parts": tracks }))?;
    write("tele.json", json!({ "rate": TRACK_RATE / TELE_EVERY, "frames": frames.div_ceil(TELE_EVERY), "scalars": TELE_SCALARS, "scope": TELE_SCOPE, "parts": teles }))?;
    write("report.json", json!({ "sampleRate": FS, "duration": n as f64 / FS, "parts": report }))?;
    Ok(())
}

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args().skip(1).collect();
    match run(&args) {
        Ok(()) => ExitCode::SUCCESS,
        Err(e) => {
            eprintln!("{e}");
            ExitCode::FAILURE
        }
    }
}
