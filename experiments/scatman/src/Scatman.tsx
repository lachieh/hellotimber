import * as stylex from "@stylexjs/stylex";
import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CAST } from "./cast";
import { BAR_S, DURATION_S, LEAD_IN_S, sectionAt } from "./score/score";
import { Stage } from "./Stage";
import type { Song } from "./Stage";
import { Tracks } from "./tracks";
import type { TracksFile } from "./tracks";
import { Transport } from "./transport";
import { instrument } from "@heywood.dev/ui/tokens/color.stylex";
import { instrumentFont } from "@heywood.dev/ui/tokens/font.stylex";
import { instrumentStyles } from "@heywood.dev/ui/controls/instrument";

import bandUrl from "../assets/band.mp3?url";
import tracksUrl from "../assets/tracks.json?url";
import renderUrl from "../assets/render.json?url";

/** What each section of the song is called on the readout. */
const SECTION_NAMES = {
  ring: "Incoming call",
  band: "The band comes in",
  hook1: "Hook",
  trade: "Trading bars with the bestiary",
  hook2: "Hook, everyone",
  tag: "Tag",
} as const;

// The stage, a transport bar under it, and the band's roll call, on the experiments' instrument
// palette.
const styles = stylex.create({
  page: {
    display: "grid",
    gridTemplateRows: "minmax(0, 1fr) auto auto",
    height: "100%",
    minHeight: 0,
  },
  stage: {
    position: "relative",
    minHeight: 0,
    backgroundImage: `radial-gradient(ellipse 70% 60% at 50% 55%, #16201b 0%, ${instrument.bg} 100%)`,
  },
  start: {
    position: "absolute",
    inset: 0,
    display: "grid",
    placeContent: "center",
    justifyItems: "center",
    gap: 14,
    padding: 24,
    backgroundColor: "rgba(10, 11, 12, 0.55)",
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
    borderColor: instrument.signal,
    borderRadius: 4,
    backgroundColor: { default: instrument.signalDim, ":hover": "rgba(143, 227, 165, 0.26)" },
    color: instrument.signal,
    fontFamily: instrumentFont.sans,
    fontSize: 14,
    fontWeight: 500,
    lineHeight: 1,
    cursor: "pointer",
  },
  startButtonWaiting: {
    borderColor: instrument.lineStrong,
    backgroundColor: instrument.signalDim,
    color: instrument.text2,
    cursor: "default",
  },
  startNote: {
    maxWidth: "44ch",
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
  readout: {
    display: "flex",
    flexGrow: 0,
    flexShrink: 0,
    gap: 10,
    margin: 0,
    color: instrument.text2,
    fontFamily: instrumentFont.mono,
    fontVariantNumeric: "tabular-nums",
  },
  bars: { minWidth: "6ch", color: instrument.text },
  // A narrow page has room for the bar, not the section's name as well.
  section: { display: { default: null, "@media (max-width: 640px)": "none" } },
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
    borderColor: instrument.line,
    borderRadius: 3,
    color: instrument.text3,
    transitionProperty: "color, border-color, background-color",
    transitionDuration: "120ms",
  },
  sounding: {
    borderColor: instrument.signal,
    backgroundColor: instrument.signalDim,
    color: instrument.text,
  },
  plays: { color: instrument.text3 },
  playsSounding: { color: instrument.signal },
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
 * The music video: the band on its stage, a transport under it, and who is playing. The audio
 * loads on the first press of Play (a browser only opens audio for a gesture).
 */
export default function Scatman() {
  const transport = useRef<Transport | undefined>(undefined);
  const song = useMemo<Song>(
    () => ({ time: () => transport.current?.time ?? 0, tracks: undefined }),
    [],
  );
  const [master, setMaster] = useState<number>();
  const [loading, setLoading] = useState<Loading>("idle");
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [sounding, setSounding] = useState("");

  // The performers' motion and the mix's level load with the page; they are small.
  useEffect(() => {
    let live = true;
    void Promise.all([
      fetch(tracksUrl).then((r) => r.json() as Promise<TracksFile>),
      fetch(renderUrl).then((r) => r.json() as Promise<{ master: number }>),
    ])
      .then(([tracks, render]) => {
        if (!live) return;
        song.tracks = new Tracks(tracks);
        setMaster(render.master);
      })
      .catch(() => live && setLoading("failed"));
    return () => {
      live = false;
      transport.current?.close();
      transport.current = undefined;
    };
  }, [song]);

  // The readout follows the song a few times a second; the stage follows it every frame itself.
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
    if (master === undefined || loading === "loading") return;
    setLoading("loading");
    try {
      const loaded = await Transport.load(bandUrl, master);
      transport.current = loaded;
      loaded.subscribe(() => setPlaying(loaded.playing));
      setLoading("ready");
      loaded.play();
    } catch {
      setLoading("failed");
    }
  }, [master, loading]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" || event.target instanceof HTMLButtonElement) return;
      event.preventDefault();
      void toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  const bar = Math.max(1, Math.floor((time - LEAD_IN_S) / BAR_S) + 1);
  const section = SECTION_NAMES[sectionAt(time).id];
  const label = playing ? "Pause" : loading === "loading" ? "Loading the band…" : "Play";
  const lit = sounding.split(" ");
  const waiting = master === undefined || loading === "loading";

  return (
    <div {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.stage)}>
        <Stage song={song} />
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
                ? "The audio didn't load. Reload to try again."
                : "Twelve Nokia 3310s. One plays the riff; the rest are sung, beatboxed, hummed and trumpeted by a simulated airway."}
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
        <p {...stylex.props(styles.readout)} aria-live="off">
          <span {...stylex.props(styles.bars)}>bar {bar}</span>
          <span {...stylex.props(styles.section)}>{section}</span>
        </p>
      </div>
      <ul {...stylex.props(styles.cast)} aria-label="The band">
        {CAST.map((performer) => {
          const sounds = lit.includes(performer.id);
          return (
            <li
              key={performer.id}
              {...stylex.props(styles.performer, sounds && styles.sounding)}
              data-performer={performer.id}
              data-sounding={sounds ? "" : undefined}
            >
              <span>{performer.name}</span>
              <span {...stylex.props(styles.plays, sounds && styles.playsSounding)}>
                {performer.plays}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
