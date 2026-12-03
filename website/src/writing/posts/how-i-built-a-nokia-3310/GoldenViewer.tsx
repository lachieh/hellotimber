import * as stylex from "@stylexjs/stylex";
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import {
  frameAt,
  GOLDEN_CHOICES,
  msAtTrack,
  playbackOf,
  recordingDetail,
  segmentsOf,
  sourceMapOf,
  trackPosition,
  type Playback,
  type SourceMap,
} from "./goldens";
import { Choices } from "../../../components/Choices";
import { Figure, FigureButton } from "../../../components/Figure";
import { PixelLcd } from "../../../components/phone/Lcd";

const styles = stylex.create({
  // Wide enough that "Play", "Pause" and "Play again" don't move what's beside it.
  play: {
    minWidth: "6.5rem",
  },
});

const CHOICES = GOLDEN_CHOICES.map((choice) => ({
  id: choice.id,
  label: choice.label,
  detail: recordingDetail(choice),
}));

interface Loaded {
  readonly id: string;
  readonly source: SourceMap;
  readonly playback: Playback;
}

/**
 * The recording's frames as segments on a track, each as wide as it was shown (short ones a little
 * wider): the playhead moves through them at the recording's pace and the frame it's in lights up.
 * Drag or click to scrub; arrow keys step a frame.
 */
function FrameTrack({
  playback,
  ms,
  onSeek,
}: {
  playback: Playback | null;
  ms: number;
  onSeek: (ms: number) => void;
}) {
  const segments = useMemo(() => (playback === null ? [] : segmentsOf(playback)), [playback]);
  const trackRef = useRef<HTMLDivElement>(null);
  if (playback === null) return <div className="fig-track" aria-hidden="true" />;

  const { frames } = playback;
  const current = frames.indexOf(frameAt(playback, ms));
  const seekTo = (clientX: number) => {
    const rect = trackRef.current!.getBoundingClientRect();
    onSeek(msAtTrack(playback, segments, ((clientX - rect.left) / rect.width) * 100));
  };
  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    seekTo(event.clientX);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) seekTo(event.clientX);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const to =
      event.key === "ArrowLeft" || event.key === "ArrowDown"
        ? current - 1
        : event.key === "ArrowRight" || event.key === "ArrowUp"
          ? current + 1
          : event.key === "Home"
            ? 0
            : event.key === "End"
              ? frames.length - 1
              : null;
    if (to === null) return;
    event.preventDefault();
    onSeek(frames[Math.min(frames.length - 1, Math.max(0, to))]!.startMs);
  };

  return (
    <div
      ref={trackRef}
      className="fig-track"
      role="slider"
      tabIndex={0}
      aria-label="Frame"
      aria-valuemin={1}
      aria-valuemax={frames.length}
      aria-valuenow={current + 1}
      aria-valuetext={`Frame ${current + 1} of ${frames.length}`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onKeyDown={onKeyDown}
    >
      {segments.map((segment, index) => (
        <span
          key={frames[index]!.frame}
          className="fig-track__segment"
          data-state={index < current ? "past" : index === current ? "current" : "future"}
          style={{ left: `${segment.left}%`, width: `${segment.width}%` }}
        />
      ))}
      <span
        className="fig-track__playhead"
        style={{ left: `${trackPosition(playback, segments, ms)}%` }}
      />
    </div>
  );
}

/** The golden's text, one span a line, so the showing frame's lines can be marked. */
const SourceLines = memo(function SourceLines({
  lines,
  block,
  row,
}: {
  lines: readonly string[];
  block: { start: number; end: number } | null;
  row: number | null;
}) {
  return lines.map((line, index) => (
    <span
      key={index}
      className="fig-golden__line"
      data-current={
        (block !== null && index >= block.start && index <= block.end) || index === row
          ? ""
          : undefined
      }
    >
      {line}
    </span>
  ));
});

/**
 * The golden's text beside the LCD, in a dark editor titled with its file name, sized so a frame's 84 columns fill its width (never under
 * 6px): the showing frame's `@image` block and its `@timeline` row are marked and scrolled to.
 */
function SourcePane({
  source,
  image,
  frame,
  label,
  status,
}: {
  source: SourceMap | null;
  image: string | null;
  frame: number | null;
  label: string;
  status: string | null;
}) {
  const preRef = useRef<HTMLPreElement>(null);
  const block = source !== null && image !== null ? (source.images.get(image) ?? null) : null;
  const row = source !== null && frame !== null ? (source.timelineRows.get(frame) ?? null) : null;
  useLayoutEffect(() => {
    const pre = preRef.current;
    const line = block === null ? null : pre?.children[block.start];
    if (pre && line instanceof HTMLElement) pre.scrollTop = line.offsetTop - pre.offsetTop;
  }, [block]);
  return (
    <div className="fig-golden__source">
      <div className="fig-golden__bar">
        <code className="fig-golden__file">{label}</code>
      </div>
      <div className="fig-golden__code">
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable, so focusable */}
        <pre ref={preRef} tabIndex={0} aria-label={label}>
          {source === null ? status : <SourceLines lines={source.lines} block={block} row={row} />}
        </pre>
      </div>
    </div>
  );
}

/**
 * A golden from the real firmware: the text file the acceptance tests read, the showing frame
 * marked in it, beside an 84×48 LCD playing it over a track of the recording's frames.
 */
export function GoldenViewer({ caption }: { caption: ReactNode }) {
  // `attempt` reloads the same choice (after a failure); a choice the reader made plays once it's
  // loaded, the first one shown on arrival doesn't (the reveal is the page's one moving thing).
  const [{ choice, attempt, play }, setPick] = useState({
    choice: GOLDEN_CHOICES[0]!.id,
    attempt: 0,
    play: false,
  });
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const msRef = useRef(0);
  msRef.current = ms;

  const choose = (id: string) =>
    setPick((now) =>
      id === now.choice && !failed ? now : { choice: id, attempt: now.attempt + 1, play: true },
    );

  useEffect(() => {
    let current = true;
    setPlaying(false);
    setMs(0);
    setFailed(false);
    const picked = GOLDEN_CHOICES.find((candidate) => candidate.id === choice)!;
    picked
      .load()
      .then((text) => {
        if (!current) return;
        setLoaded({
          id: picked.id,
          source: sourceMapOf(text),
          playback: playbackOf(text, picked.id),
        });
        setPlaying(play);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [choice, attempt, play]);

  const showing = loaded?.id === choice ? loaded : null;
  const playback = showing?.playback ?? null;
  const durationMs = playback?.durationMs ?? 0;

  // Play: the timeline on the wall clock, from wherever the playhead is (from the end, the start).
  useEffect(() => {
    if (!playing || playback === null) return;
    const from = msRef.current >= durationMs ? 0 : msRef.current;
    const start = performance.now() - from;
    let raf = requestAnimationFrame(function tick(now) {
      const next = Math.min(durationMs, now - start);
      setMs(next);
      if (next >= durationMs) setPlaying(false);
      else raf = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, playback, durationMs]);

  const frame = playback === null ? null : frameAt(playback, ms);
  const picked = GOLDEN_CHOICES.find((candidate) => candidate.id === choice)!;
  const status = failed
    ? "Couldn't load this recording. Choose it again to retry."
    : playback === null
      ? "Loading…"
      : null;
  const file = `${choice}.lcd.txt`;

  return (
    <Figure kind="golden" caption={caption}>
      <div className="fig-golden">
        <Choices label="Recording" choices={CHOICES} value={choice} onChoose={choose} />
        <p className="sr-only" aria-live="polite">
          {failed
            ? `Couldn't load ${picked.label}. Choose it again to retry.`
            : playback === null
              ? `Loading ${picked.label}…`
              : `${picked.label}: ${recordingDetail(picked)}.`}
        </p>
        <div className="fig-golden__stage">
          <SourcePane
            source={showing?.source ?? null}
            image={frame?.image ?? null}
            frame={frame?.frame ?? null}
            label={file}
            status={status}
          />
          <div className="fig-golden__screen">
            <PixelLcd
              pixels={frame?.pixels ?? null}
              label={
                frame === null ? "The LCD" : `The LCD at frame ${frame.frame}, image ${frame.image}`
              }
              status={status}
            />
            <div className="fig-golden__transport">
              <FigureButton
                style={styles.play}
                disabled={playback === null}
                onClick={() => setPlaying((now) => !now)}
              >
                {playing ? "Pause" : ms >= durationMs && durationMs > 0 ? "Play again" : "Play"}
              </FigureButton>
              <p className="fig-golden__frame">
                {playback !== null && frame !== null
                  ? `Frame ${playback.frames.indexOf(frame) + 1} of ${playback.frames.length}`
                  : ""}
              </p>
            </div>
            <FrameTrack
              playback={playback}
              ms={ms}
              onSeek={(next) => {
                setPlaying(false);
                setMs(next);
              }}
            />
          </div>
        </div>
      </div>
    </Figure>
  );
}
