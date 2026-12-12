import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { editor } from "./golden.stylex";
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
import { Choices, Choice } from "../../../components/Choices";
import { Figure, FigureButton } from "../../../components/Figure";
import { color, media, page } from "@hellotimber/instrument-ui/tokens.stylex";
import { focus } from "../../../components/focus";
import { VisuallyHidden } from "../../../components/VisuallyHidden";
import { PixelLcd } from "../../../components/phone/Lcd";

const styles = stylex.create({
  // Wide enough that "Play", "Pause" and "Play again" don't move what's beside it.
  play: {
    minWidth: "6.5rem",
    minHeight: { default: "2.5rem", [media.narrow]: "2.75rem" },
  },
  golden: { display: "grid", gridTemplateColumns: "minmax(0, 1fr)", gap: "1rem" },
  stage: {
    display: "grid",
    gridTemplateColumns: { default: "13rem minmax(0, 1fr)", [media.narrow]: "minmax(0, 1fr)" },
    gap: "1rem 1.5rem",
  },
  screen: {
    display: "grid",
    alignContent: "start",
    gap: "0.5rem",
    gridTemplateColumns: {
      default: "minmax(0, 1fr)",
      [media.narrow]: "minmax(0, 1fr) minmax(0, 1fr)",
    },
    columnGap: { default: null, [media.narrow]: "1rem" },
    alignItems: { default: null, [media.narrow]: "center" },
  },
  pane: { marginTop: 0 },
  controls: { display: "grid", gap: "0.5rem" },
  transport: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexDirection: { default: "row", [media.narrow]: "column" },
    gap: { default: "1rem", [media.narrow]: "0.25rem" },
  },
  frame: {
    textAlign: "right",
    color: color.ink2,
    fontSize: page.label,
    fontVariantNumeric: "tabular-nums",
  },
  track: {
    position: "relative",
    height: { default: "1.75rem", [media.narrow]: "2.75rem" },
    marginBlock: "0.375rem",
    marginInline: 0,
    touchAction: "none",
    cursor: "pointer",
    outlineOffset: { default: null, ":focus-visible": 4 },
  },
  segment: (left: string, width: string) => ({
    position: "absolute",
    top: 0,
    bottom: 0,
    borderRightWidth: 2,
    borderRightStyle: "solid",
    borderRightColor: color.paper,
    backgroundColor: color.hairline,
    left,
    width,
  }),
  past: { backgroundColor: `color-mix(in oklch, ${color.ink2} 45%, ${color.paper})` },
  current: { backgroundColor: color.ink },
  playhead: (left: string) => ({
    position: "absolute",
    top: "-0.375rem",
    bottom: "-0.375rem",
    width: 2,
    marginLeft: -1,
    backgroundColor: color.signal,
    pointerEvents: "none",
    left,
  }),
  // An always-dark editor. Each 84-column image fills the width, never under 6px per em.
  source: {
    overflow: "hidden",
    borderRadius: 6,
    backgroundColor: editor.background,
    colorScheme: "dark",
  },
  bar: {
    display: "flex",
    alignItems: "center",
    paddingBlock: "0.375rem",
    paddingInline: "0.75rem",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: editor.rule,
    backgroundColor: editor.bar,
  },
  file: {
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    color: editor.file,
    fontSize: page.label,
    fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    overflowWrap: "anywhere",
  },
  code: { containerType: "inline-size" },
  pre: {
    height: "49em",
    margin: 0,
    paddingBlock: 0,
    paddingInline: editor.gutter,
    borderWidth: 0,
    borderStyle: "none",
    fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace',
    tabSize: 2,
    overflow: "auto",
    color: editor.text,
    fontSize: `max(6px, calc((100cqi - 2 * ${editor.gutter}) / 84 / 0.6))`,
    lineHeight: 1,
    scrollbarColor: `${editor.scrollbar} transparent`,
    scrollbarWidth: "thin",
    outlineOffset: { default: null, ":focus-visible": -2 },
  },
  // An empty line keeps its height so the showing block has exact offsets to scroll by.
  line: { display: "block", minHeight: "1em" },
  currentLine: {
    marginBlock: 0,
    marginInline: `calc(-1 * ${editor.gutter})`,
    paddingBlock: 0,
    paddingInline: editor.gutter,
    backgroundColor: editor.currentBackground,
    color: editor.current,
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
  if (playback === null)
    return <div {...stylex.props(focus.ring, styles.track)} aria-hidden="true" />;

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
      {...stylex.props(focus.ring, styles.track)}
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
          {...stylex.props(
            styles.segment(`${segment.left}%`, `${segment.width}%`),
            index < current && styles.past,
            index === current && styles.current,
          )}
        />
      ))}
      <span {...stylex.props(styles.playhead(`${trackPosition(playback, segments, ms)}%`))} />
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
      {...stylex.props(
        styles.line,
        ((block !== null && index >= block.start && index <= block.end) || index === row) &&
          styles.currentLine,
      )}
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
    <div {...stylex.props(styles.source)}>
      <div {...stylex.props(styles.bar)}>
        <code {...stylex.props(styles.file)}>{label}</code>
      </div>
      <div {...stylex.props(styles.code)}>
        {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable, so focusable */}
        <pre {...stylex.props(focus.ring, styles.pre)} ref={preRef} tabIndex={0} aria-label={label}>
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
function GoldenViewerBody() {
  // `attempt` reloads the same choice (after a failure); a choice the reader made plays once it's
  // loaded. The initial choice waits for the LCD to reach the viewport midpoint.
  const [{ choice, attempt, play }, setPick] = useState({
    choice: GOLDEN_CHOICES[0]!.id,
    attempt: 0,
    play: false,
  });
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [failed, setFailed] = useState(false);
  const [ms, setMs] = useState(0);
  const [playing, setPlaying] = useState(false);
  const lcdRef = useRef<HTMLDivElement>(null);
  const autoplayConsumed = useRef(false);
  const msRef = useRef(0);
  msRef.current = ms;

  const choose = (id: string) => {
    autoplayConsumed.current = true;
    setPick((now) =>
      id === now.choice && !failed ? now : { choice: id, attempt: now.attempt + 1, play: true },
    );
  };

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
        if (play) setPlaying(true);
      })
      .catch(() => {
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [choice, attempt, play]);

  useEffect(() => {
    const lcd = lcdRef.current;
    if (lcd === null || typeof IntersectionObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (motion.matches) return;

    let observer: IntersectionObserver | undefined;
    const observeMidpoint = () => {
      observer?.disconnect();
      if (autoplayConsumed.current) return;
      // IntersectionObserver resolves percentage margins against the root's width.
      const inset = -document.documentElement.clientHeight / 2;
      const midpoint = new IntersectionObserver(
        (entries) => {
          if (autoplayConsumed.current || motion.matches) return;
          if (!entries.some((entry) => entry.isIntersecting)) return;
          autoplayConsumed.current = true;
          midpoint.disconnect();
          setPlaying(true);
        },
        { rootMargin: `${inset}px 0px`, threshold: 0 },
      );
      observer = midpoint;
      midpoint.observe(lcd);
    };
    observeMidpoint();
    window.addEventListener("resize", observeMidpoint);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", observeMidpoint);
    };
  }, []);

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
    <div {...stylex.props(styles.golden)}>
      <Choices label="Recording" value={choice} onChoose={choose}>
        {CHOICES.map((item) => (
          <Choice key={item.id} id={item.id} detail={item.detail}>
            {item.label}
          </Choice>
        ))}
      </Choices>
      <VisuallyHidden aria-live="polite">
        {failed
          ? `Couldn't load ${picked.label}. Choose it again to retry.`
          : playback === null
            ? `Loading ${picked.label}…`
            : `${picked.label}: ${recordingDetail(picked)}.`}
      </VisuallyHidden>
      <div {...stylex.props(styles.stage)}>
        <div {...stylex.props(styles.screen)}>
          <PixelLcd
            paneRef={lcdRef}
            paneStyle={styles.pane}
            pixels={frame?.pixels ?? null}
            label={
              frame === null ? "The LCD" : `The LCD at frame ${frame.frame}, image ${frame.image}`
            }
            status={status}
          />
          <div {...stylex.props(styles.controls)}>
            <div {...stylex.props(styles.transport)}>
              <FigureButton
                style={styles.play}
                disabled={playback === null}
                onClick={() => {
                  autoplayConsumed.current = true;
                  setPlaying((now) => !now);
                }}
              >
                {playing ? "Pause" : ms >= durationMs && durationMs > 0 ? "Play again" : "Play"}
              </FigureButton>
              <p {...stylex.props(styles.frame)}>
                {playback !== null && frame !== null
                  ? `Frame ${playback.frames.indexOf(frame) + 1} of ${playback.frames.length}`
                  : ""}
              </p>
            </div>
            <FrameTrack
              playback={playback}
              ms={ms}
              onSeek={(next) => {
                autoplayConsumed.current = true;
                setPlaying(false);
                setMs(next);
              }}
            />
          </div>
        </div>
        <SourcePane
          source={showing?.source ?? null}
          image={frame?.image ?? null}
          frame={frame?.frame ?? null}
          label={file}
          status={status}
        />
      </div>
    </div>
  );
}

export function GoldenViewer({ caption, style }: { caption: ReactNode; style?: StyleXStyles }) {
  return (
    <Figure caption={caption} style={style}>
      <GoldenViewerBody />
    </Figure>
  );
}
