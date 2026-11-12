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
import "./scatman-chimera.css";

const FILES = "/exp/scatman-chimera";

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
      fetch(`${FILES}/tracks.json`).then((r) => r.json() as Promise<TracksFile>),
      fetch(`${FILES}/tele.json`).then((r) => r.json() as Promise<TeleFile>),
      initChimera(`${FILES}/chimera.wasm`),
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
        (id) => `${FILES}/stems/${id}.mp3`,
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
    <div className="chim">
      <div className="chim-stage">
        <div className="chim-frame">
          {Display !== undefined && <Display song={song} staging={staging} />}
        </div>
        {!playing && time === 0 && (
          <div className="chim-start">
            <button
              type="button"
              className="chim-start__button"
              onClick={() => void toggle()}
              disabled={waiting}
            >
              <Play size={18} strokeWidth={1.5} aria-hidden="true" />
              {loading === "loading" ? "Loading the band…" : "Play"}
            </button>
            <p className="chim-start__note">
              {loading === "failed"
                ? "The band didn't load. Reload to try again."
                : "Eight voices, no instruments. Every sound is air moving through a modelled throat, and each head moves as the engine moved it to sing."}
            </p>
          </div>
        )}
      </div>
      <div className="chim-bar">
        <button
          type="button"
          className="chim-bar__play"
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
          className="chim-bar__scrub"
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
        <div className="chim-bar__visual" role="group" aria-label="Visual">
          {VISUALS.map(([id, name]) => (
            <button
              key={id}
              type="button"
              className="chim-bar__format"
              aria-pressed={visual === id}
              onClick={() => setVisual(id)}
            >
              {name}
            </button>
          ))}
        </div>
        <button
          type="button"
          className="chim-bar__format"
          aria-expanded={choosing}
          aria-controls="chim-view"
          onClick={() => setChoosing(!choosing)}
        >
          View
        </button>
      </div>
      {choosing && (
        <div id="chim-view" className="chim-view" role="group" aria-label="Layout">
          {[{ id: FOLLOW, name: "Song" }, ...HOLDS[visual]].map((layout) => (
            <button
              key={layout.id}
              type="button"
              className="chim-bar__format"
              aria-pressed={held[visual] === layout.id}
              onClick={() => setHeld({ ...held, [visual]: layout.id })}
            >
              {layout.name}
            </button>
          ))}
        </div>
      )}
      <ul className="chim-cast" aria-label="The band: switch a performer off or on">
        {CAST.map((performer) => {
          const on = !off.split(" ").includes(performer.id);
          return (
            <li key={performer.id}>
              <button
                type="button"
                className="chim-cast__performer"
                data-performer={performer.id}
                data-sounding={on && lit.includes(performer.id) ? "" : undefined}
                aria-pressed={on}
                onClick={() => setVoice(performer.id, !on)}
              >
                <span className="chim-cast__name">{performer.name}</span>
                <span className="chim-cast__plays">{performer.plays}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
