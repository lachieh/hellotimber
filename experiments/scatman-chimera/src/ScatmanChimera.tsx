import * as stylex from "@stylexjs/stylex";
import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType } from "react";
import { BILLING, CAST, GROUPS } from "./cast";
import { initChimera } from "./chimera/wasm/chimera.ts";
import { Tracks } from "./data";
import type { TracksFile } from "./data";
import { DURATION_S } from "./score";
import type { Song, Staging } from "./song";
import { FOLLOW, LAYOUTS } from "./storyboard";
import type { TeleFile } from "./tele";
import { Transport } from "./transport";
import { instrumentStyles } from "@heywood.dev/ui/controls/instrument";
import { instrument } from "@heywood.dev/ui/tokens/color.stylex";
import { instrumentFont } from "@heywood.dev/ui/tokens/font.stylex";

import "./fonts.css";
import tracksUrl from "../assets/tracks.json?url";
import teleUrl from "../assets/tele.json?url";
import wasmUrl from "../assets/chimera.wasm?url";
import bassUrl from "../assets/stems/bass.mp3?url";
import choir1Url from "../assets/stems/choir1.mp3?url";
import choir2Url from "../assets/stems/choir2.mp3?url";
import choir3Url from "../assets/stems/choir3.mp3?url";
import drumsUrl from "../assets/stems/drums.mp3?url";
import hatsUrl from "../assets/stems/hats.mp3?url";
import leadUrl from "../assets/stems/lead.mp3?url";
import riffUrl from "../assets/stems/riff.mp3?url";

const stemUrls: Readonly<Record<string, string>> = {
  bass: bassUrl,
  choir1: choir1Url,
  choir2: choir2Url,
  choir3: choir3Url,
  drums: drumsUrl,
  hats: hatsUrl,
  lead: leadUrl,
  riff: riffUrl,
};

/** The band's two looks: the record's video restaged as a wall of silver panels, and CHIMERA's
 *  own, a head to a pane on a dark screen. */
type Visual = "wall" | "heads";
const VISUALS: readonly (readonly [Visual, string])[] = [
  ["wall", "Video"],
  ["heads", "Heads"],
];

/** What each can be held on: the layouts its own arrangement of the song uses. */
const HOLDS: Readonly<Record<Visual, readonly { readonly id: string; readonly name: string }[]>> = {
  wall: LAYOUTS,
  heads: GROUPS,
};

/** CHIMERA's own vector-display palette: blue for structure, amber for sound. */
const BLUE = "#4fb6f2";
const BLUE_DIM = "rgba(79, 182, 242, 0.16)";
const AMBER = "#ffb340";
const AMBER_DIM = "rgba(255, 179, 64, 0.14)";

// The display, a transport under it, the layouts when asked for, and the band's switches: the
// experiments' instrument panel in CHIMERA's colours.
const styles = stylex.create({
  page: {
    display: "grid",
    gridTemplateRows: "minmax(0, 1fr)",
    gridAutoRows: "auto",
    height: "100%",
    minHeight: 0,
    accentColor: BLUE,
  },
  stage: { position: "relative", minHeight: 0, backgroundColor: "#000" },
  // What a video of the display would hold: the whole stage.
  frame: { position: "absolute", inset: 0, containerType: "size" },
  start: {
    position: "absolute",
    inset: 0,
    display: "grid",
    placeContent: "center",
    justifyItems: "center",
    gap: 14,
    padding: 24,
    backgroundColor: "rgba(0, 0, 0, 0.6)",
    textAlign: "center",
  },
  startButton: {
    display: "inline-flex",
    alignItems: "center",
    gap: 10,
    paddingBlock: 12,
    paddingInline: 22,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: BLUE,
    borderRadius: 4,
    backgroundColor: { default: BLUE_DIM, ":hover": "rgba(79, 182, 242, 0.26)" },
    color: BLUE,
    fontFamily: instrumentFont.sans,
    fontSize: 14,
    fontWeight: 500,
    lineHeight: 1,
    cursor: "pointer",
  },
  startButtonWaiting: {
    borderColor: instrument.lineStrong,
    backgroundColor: BLUE_DIM,
    color: instrument.text2,
    cursor: "default",
  },
  startNote: {
    maxWidth: "46ch",
    margin: 0,
    color: instrument.text2,
    fontSize: 13,
    lineHeight: 1.5,
  },
  bar: {
    display: "flex",
    alignItems: "center",
    gap: 12,
    paddingBlock: 8,
    paddingInline: 14,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: instrument.line,
    backgroundColor: instrument.surface,
  },
  play: {
    display: "grid",
    placeItems: "center",
    flexGrow: 0,
    flexShrink: 0,
    width: 28,
    height: 28,
    padding: 0,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: instrument.lineStrong,
    borderRadius: 4,
    backgroundColor: instrument.surface2,
    color: instrument.text,
    cursor: "pointer",
  },
  playWaiting: { color: instrument.text3, cursor: "default" },
  scrub: { flexGrow: 1, flexShrink: 1, flexBasis: "0%", minWidth: 0 },
  visual: { display: "flex", flexGrow: 0, flexShrink: 0, gap: 4 },
  // A choice on the bar: a visual, the layouts' switch, a layout.
  choice: {
    flexGrow: 0,
    flexShrink: 0,
    height: 28,
    paddingBlock: 0,
    paddingInline: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: instrument.lineStrong,
    borderRadius: 4,
    backgroundColor: instrument.surface2,
    color: instrument.text2,
    fontFamily: instrumentFont.mono,
    fontSize: 11,
    fontWeight: 500,
    lineHeight: 1,
    cursor: "pointer",
  },
  chosen: { borderColor: BLUE, backgroundColor: BLUE_DIM, color: BLUE },
  open: { borderColor: instrument.text2, color: instrument.text },
  // The layouts a listener may hold the display on.
  layouts: {
    display: "flex",
    flexWrap: "wrap",
    gap: 4,
    paddingBlock: 8,
    paddingInline: 14,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: instrument.line,
    backgroundColor: instrument.surface,
  },
  cast: {
    display: "flex",
    flexWrap: "wrap",
    rowGap: 4,
    columnGap: 6,
    margin: 0,
    paddingTop: 8,
    paddingInline: 14,
    paddingBottom: 10,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: instrument.line,
    backgroundColor: instrument.bg,
    listStyleType: "none",
  },
  performer: {
    display: "flex",
    gap: 6,
    paddingBlock: 3,
    paddingInline: 8,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: { default: instrument.line, ":hover": instrument.lineStrong },
    borderRadius: 3,
    backgroundColor: "transparent",
    color: instrument.text2,
    fontFamily: "inherit",
    fontSize: "inherit",
    lineHeight: "inherit",
    cursor: "pointer",
    transitionProperty: "color, border-color, background-color",
    transitionDuration: "120ms",
  },
  // A performer switched off.
  off: { borderStyle: "dashed", color: instrument.text3, textDecorationLine: "line-through" },
  sounding: { borderColor: AMBER, backgroundColor: AMBER_DIM, color: instrument.text },
  plays: { color: instrument.text3 },
  playsSounding: { color: AMBER },
});

type Loading = "idle" | "loading" | "ready" | "failed";

/** The performers sounding at `t`, as one string of ids (to compare). */
function soundingAt(song: Song, t: number, playing: boolean): string {
  if (!playing) return "";
  return CAST.filter((p) => (song.tracks?.recentLevel(p.id, t, 0.5) ?? 0) > 0.02)
    .map((p) => p.id)
    .join(" ");
}

/**
 * The music video: the band on its display, a transport under it, and who is sounding. The audio
 * loads on the first press of Play (a browser only opens audio for a gesture).
 */
export default function ScatmanChimera() {
  const transport = useRef<Transport | undefined>(undefined);
  const song = useMemo<Song>(
    () => ({
      time: () => transport.current?.time ?? 0,
      playing: () => transport.current?.playing ?? false,
      tracks: undefined,
      tele: undefined,
    }),
    [],
  );
  /** The band's two displays, once CHIMERA's engine and what it recorded have loaded. */
  const [displays, setDisplays] =
    useState<Record<Visual, ComponentType<{ song: Song; staging: Staging }>>>();
  /** Which of them is showing. */
  const [visual, setVisual] = useState<Visual>("wall");
  /** Whether the layouts are offered, and the one each visual is held on (or follows the song). */
  const [choosing, setChoosing] = useState(false);
  const [held, setHeld] = useState<Record<Visual, string>>({ wall: FOLLOW, heads: FOLLOW });
  const [loading, setLoading] = useState<Loading>("idle");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [sounding, setSounding] = useState("");
  /** The voices turned off, as one string of ids (and the same for the transport, which may not
   *  have loaded yet). */
  const [off, setOff] = useState("");
  const silenced = useRef<readonly string[]>([]);
  /** A performer switched off is neither heard nor shown. */
  const staging = useMemo<Staging>(
    () => ({ layout: held[visual], on: BILLING.filter((id) => !off.split(" ").includes(id)) }),
    [held, visual, off],
  );
  const setVoice = useCallback((id: string, on: boolean) => {
    const next = silenced.current.filter((other) => other !== id);
    if (!on) next.push(id);
    silenced.current = next;
    transport.current?.voice(id, on);
    setOff(next.join(" "));
  }, []);

  // CHIMERA's engine (it shapes every head) and what the performers did load with the page, so
  // the band is on the display before Play. The display's code reaches the engine as it loads,
  // so it is fetched only once the engine is up.
  useEffect(() => {
    let live = true;
    void Promise.all([
      fetch(tracksUrl).then((r) => r.json() as Promise<TracksFile>),
      fetch(teleUrl).then((r) => r.json() as Promise<TeleFile>),
      initChimera(wasmUrl),
    ])
      .then(async ([tracks, tele]) => {
        const [wall, heads] = await Promise.all([import("./Wall"), import("./Heads")]);
        if (!live) return;
        song.tracks = new Tracks(tracks);
        song.tele = tele;
        setDisplays({ wall: wall.default, heads: heads.default });
      })
      .catch(() => live && setLoading("failed"));
    return () => {
      live = false;
      transport.current?.close();
      transport.current = undefined;
    };
  }, [song]);

  // The scrubber and the band's chips follow the song a few times a second; the stage follows
  // it every frame itself.
  useEffect(() => {
    const tick = setInterval(() => {
      const t = transport.current?.time ?? 0;
      setTime(t);
      setSounding(soundingAt(song, t, transport.current?.playing ?? false));
    }, 100);
    return () => clearInterval(tick);
  }, [song]);

  const toggle = useCallback(async () => {
    if (transport.current !== undefined) return transport.current.toggle();
    if (displays === undefined || loading === "loading") return;
    setLoading("loading");
    try {
      const loaded = await Transport.load(
        CAST.map((performer) => performer.id),
        (id) => stemUrls[id]!,
      );
      for (const id of silenced.current) loaded.voice(id, false);
      transport.current = loaded;
      loaded.subscribe(() => setPlaying(loaded.playing));
      setLoading("ready");
      loaded.play();
    } catch {
      setLoading("failed");
    }
  }, [displays, loading]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      void toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const label = playing ? "Pause" : loading === "loading" ? "Loading the band…" : "Play";
  const lit = sounding.split(" ");
  const waiting = displays === undefined || loading === "loading";
  const Display = displays?.[visual];

  return (
    <div {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.stage)}>
        <div {...stylex.props(styles.frame)}>
          {Display !== undefined && <Display song={song} staging={staging} />}
        </div>
        {!playing && time === 0 && (
          <div {...stylex.props(styles.start)}>
            <button
              type="button"
              {...stylex.props(
                instrumentStyles.focus,
                styles.startButton,
                waiting && styles.startButtonWaiting,
              )}
              onClick={() => void toggle()}
              disabled={waiting}
            >
              <Play size={18} strokeWidth={1.5} aria-hidden="true" />
              {loading === "loading" ? "Loading the band…" : "Play"}
            </button>
            <p {...stylex.props(styles.startNote)}>
              {loading === "failed"
                ? "The band didn't load. Reload to try again."
                : "Eight voices, no instruments. Every sound is air moving through a modelled throat, and each head moves as the engine moved it to sing."}
            </p>
          </div>
        )}
      </div>
      <div {...stylex.props(styles.bar)}>
        <button
          type="button"
          {...stylex.props(instrumentStyles.focus, styles.play, waiting && styles.playWaiting)}
          onClick={() => void toggle()}
          aria-label={label}
          disabled={waiting}
        >
          {playing ? (
            <Pause size={14} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Play size={14} strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
        <input
          {...stylex.props(instrumentStyles.focus, styles.scrub)}
          type="range"
          min={0}
          max={DURATION_S}
          step={0.01}
          value={time}
          aria-label="Position in the song"
          disabled={transport.current === undefined}
          onChange={(event) => {
            transport.current?.seek(Number(event.target.value));
            setTime(Number(event.target.value));
          }}
        />
        <div {...stylex.props(styles.visual)} role="group" aria-label="Visual">
          {VISUALS.map(([id, name]) => (
            <button
              key={id}
              type="button"
              {...stylex.props(
                instrumentStyles.focus,
                styles.choice,
                visual === id && styles.chosen,
              )}
              aria-pressed={visual === id}
              onClick={() => setVisual(id)}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          {...stylex.props(instrumentStyles.focus, styles.choice, choosing && styles.open)}
          aria-expanded={choosing}
          aria-controls="chim-view"
          onClick={() => setChoosing(!choosing)}
        >
          View
        </button>
      </div>
      {choosing && (
        <div id="chim-view" {...stylex.props(styles.layouts)} role="group" aria-label="Layout">
          {[{ id: FOLLOW, name: "Song" }, ...HOLDS[visual]].map((layout) => (
            <button
              key={layout.id}
              type="button"
              {...stylex.props(
                instrumentStyles.focus,
                styles.choice,
                held[visual] === layout.id && styles.chosen,
              )}
              aria-pressed={held[visual] === layout.id}
              onClick={() => setHeld({ ...held, [visual]: layout.id })}
            >
              {layout.name}
            </button>
          ))}
        </div>
      )}
      <ul {...stylex.props(styles.cast)} aria-label="The band: switch a performer off or on">
        {CAST.map((performer) => {
          const on = !off.split(" ").includes(performer.id);
          const sounds = on && lit.includes(performer.id);
          return (
            <li key={performer.id}>
              <button
                type="button"
                {...stylex.props(
                  instrumentStyles.focus,
                  styles.performer,
                  !on && styles.off,
                  sounds && styles.sounding,
                )}
                data-performer={performer.id}
                data-sounding={sounds ? "" : undefined}
                aria-pressed={on}
                onClick={() => setVoice(performer.id, !on)}
              >
                <span>{performer.name}</span>
                <span {...stylex.props(styles.plays, sounds && styles.playsSounding)}>
                  {performer.plays}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
