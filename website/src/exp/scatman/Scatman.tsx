import { Pause, Play } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CAST } from "./cast";
import { BAR_S, DURATION_S, LEAD_IN_S, sectionAt } from "./score/score";
import { Stage } from "./Stage";
import type { Song } from "./Stage";
import { Tracks } from "./tracks";
import type { TracksFile } from "./tracks";
import { Transport } from "./transport";
import "./scatman.css";

const FILES = "/exp/scatman";

/** What each section of the song is called on the readout. */
const SECTION_NAMES = {
  ring: "Incoming call",
  band: "The band comes in",
  hook1: "Hook",
  trade: "Trading bars with the bestiary",
  hook2: "Hook, everyone",
  tag: "Tag",
} as const;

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
      fetch(`${FILES}/tracks.json`).then((r) => r.json() as Promise<TracksFile>),
      fetch(`${FILES}/render.json`).then((r) => r.json() as Promise<{ master: number }>),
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
      const loaded = await Transport.load(`${FILES}/band.mp3`, master);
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

  return (
    <div className="scat">
      <div className="scat-stage">
        <Stage song={song} />
        {!playing && time === 0 && (
          <div className="scat-start">
            <button
              type="button"
              className="scat-start__button"
              onClick={() => void toggle()}
              disabled={master === undefined || loading === "loading"}
            >
              <Play size={18} strokeWidth={1.5} aria-hidden="true" />
              {loading === "loading" ? "Loading the band…" : "Play"}
            </button>
            <p className="scat-start__note">
              {loading === "failed"
                ? "The audio didn't load. Reload to try again."
                : "Twelve Nokia 3310s. One plays the riff; the rest are sung, beatboxed, hummed and trumpeted by a simulated airway."}
            </p>
          </div>
        )}
      </div>
      <div className="scat-bar">
        <button
          type="button"
          className="scat-bar__play"
          onClick={() => void toggle()}
          aria-label={label}
          disabled={master === undefined || loading === "loading"}
        >
          {playing ? (
            <Pause size={14} strokeWidth={1.5} aria-hidden="true" />
          ) : (
            <Play size={14} strokeWidth={1.5} aria-hidden="true" />
          )}
        </button>
        <input
          className="scat-bar__scrub"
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
        <p className="scat-bar__readout" aria-live="off">
          <span className="scat-bar__bars">bar {bar}</span>
          <span>{section}</span>
        </p>
      </div>
      <ul className="scat-cast" aria-label="The band">
        {CAST.map((performer) => (
          <li
            key={performer.id}
            className="scat-cast__performer"
            data-performer={performer.id}
            data-sounding={lit.includes(performer.id) ? "" : undefined}
          >
            <span className="scat-cast__name">{performer.name}</span>
            <span className="scat-cast__plays">{performer.plays}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
