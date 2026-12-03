import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useContributionHistory } from "./contributions/history";
import {
  contributionNumber as number,
  contributionPlot,
  monthLabel,
  PLOT_HEIGHT,
} from "./commit-history-plot";
import { Figure } from "../../../components/Figure";
import * as stylex from "@stylexjs/stylex";
import { color, font } from "../../../tokens.stylex";
import { focus } from "../../../components/focus";
import { TextLink } from "../../../components/Link";
import { VisuallyHidden } from "../../../components/VisuallyHidden";

const styles = stylex.create({
  chart: { width: "100%", minWidth: 0, fontVariantNumeric: "tabular-nums" },
  total: { margin: 0, fontSize: "1rem" },
  number: { fontWeight: 600 },
  meta: {
    marginBlock: "0.5rem",
    marginInline: 0,
    color: color.ink2,
    fontSize: "0.8125rem",
    lineHeight: 1.4,
  },
  plot: { display: "block", overflow: "visible", marginBlock: "1rem" },
  text: {
    fill: color.ink2,
    fontFamily: font.sans,
    fontSize: 12,
    fontStyle: "normal",
    fontWeight: 400,
    fontVariant: "normal",
    fontStretch: "normal",
    lineHeight: "normal",
    fontKerning: "auto",
  },
  rule: { stroke: color.hairline, strokeWidth: 1 },
  line: { fill: "none", stroke: color.ink, strokeWidth: 1.5, strokeLinejoin: "round" },
  now: { fill: color.signal },
  guide: { stroke: color.ink2 },
  readout: {
    fill: color.ink,
    stroke: color.paper,
    strokeWidth: 4,
    strokeLinejoin: "round",
    paintOrder: "stroke",
  },
  hitArea: { cursor: "crosshair" },
});

export function CommitHistory({ caption }: { caption: ReactNode }) {
  return (
    <Figure kind="commit-history" caption={caption} label="GitHub contribution history">
      <CommitHistoryBody />
    </Figure>
  );
}

function CommitHistoryBody() {
  const history = useContributionHistory();
  const [width, setWidth] = useState(640);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    const element = frame.current;
    if (element === null) return;
    const measure = () => setWidth(Math.max(240, element.clientWidth));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const plot = useMemo(() => contributionPlot(history, width), [history, width]);
  const { left, right, top, bottom } = plot;
  const plotted = plot.points.length;
  const active = activeIndex === null ? undefined : plot.points[activeIndex];
  const readoutX =
    active === undefined ? left : Math.max(left + 60, Math.min(right - 60, active.x));
  const activeLabel =
    active === undefined
      ? ""
      : `${number.format(active.count)} ${active.count === 1 ? "contribution" : "contributions"}`;

  return (
    <div {...stylex.props(styles.chart)} ref={frame}>
      <p {...stylex.props(styles.total)}>
        Lifetime GitHub contributions:{" "}
        <strong {...stylex.props(styles.number)}>{number.format(history.total)}</strong>
      </p>
      <svg
        {...stylex.props(focus.ring, styles.plot)}
        width="100%"
        height={PLOT_HEIGHT}
        viewBox={`0 0 ${width} ${PLOT_HEIGHT}`}
        role="img"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-desc${plotted > 0 ? ` ${id}-keys` : ""}`}
        tabIndex={plotted > 0 ? 0 : undefined}
        onFocus={() => setActiveIndex((index) => index ?? 0)}
        onBlur={() => setActiveIndex(null)}
        onKeyDown={(event) => {
          switch (event.key) {
            case "Home":
              setActiveIndex(0);
              break;
            case "End":
              setActiveIndex(plotted - 1);
              break;
            case "ArrowLeft":
              setActiveIndex((index) => Math.max(0, (index ?? 0) - 1));
              break;
            case "ArrowRight":
              setActiveIndex((index) => Math.min(plotted - 1, (index ?? -1) + 1));
              break;
            case "Escape":
              setActiveIndex(null);
              return;
            default:
              return;
          }
          event.preventDefault();
        }}
      >
        <title id={`${id}-title`}>Lachlan&apos;s GitHub contributions per month</title>
        <desc id={`${id}-desc`}>{plot.summary}</desc>
        {plot.ticks.map(({ count, y }) => (
          <g key={count}>
            <line {...stylex.props(styles.rule)} x1={left} x2={right} y1={y} y2={y} />
            <text {...stylex.props(styles.text)} x={left - 8} y={y + 4} textAnchor="end">
              {number.format(count)}
            </text>
          </g>
        ))}
        <polyline {...stylex.props(styles.line)} points={plot.line} />
        {plot.years.map(({ month, x }) => (
          <text {...stylex.props(styles.text)} key={month} x={x} y={166} textAnchor="middle">
            {month.slice(0, 4)}
          </text>
        ))}
        {plot.range !== undefined && (
          <>
            <text {...stylex.props(styles.text)} x={left} y={166}>
              {plot.range.first}
            </text>
            <text {...stylex.props(styles.text)} x={right} y={166} textAnchor="end">
              {plot.range.last}
            </text>
          </>
        )}
        {plot.tip !== undefined && (
          <circle {...stylex.props(styles.now)} cx={plot.tip.x} cy={plot.tip.y} r="3" />
        )}
        {active !== undefined && (
          <g aria-hidden="true">
            <line
              {...stylex.props(styles.guide)}
              data-contribution-guide
              x1={active.x}
              x2={active.x}
              y1={top}
              y2={bottom}
              strokeWidth={0.5}
              vectorEffect="non-scaling-stroke"
            />
            <circle {...stylex.props(styles.now)} cx={active.x} cy={active.y} r="3" />
            <text
              {...stylex.props(styles.text, styles.readout)}
              x={readoutX}
              y={top + 12}
              textAnchor="middle"
            >
              {monthLabel(active.month)}
              <tspan x={readoutX} dy="15">
                {activeLabel}
              </tspan>
            </text>
          </g>
        )}
        {plotted > 0 && (
          <rect
            {...stylex.props(styles.hitArea)}
            data-contribution-hit-area
            x={left}
            y={top}
            width={right - left}
            height={bottom - top}
            fill="transparent"
            aria-hidden="true"
            onPointerMove={(event) => {
              const bounds = event.currentTarget.getBoundingClientRect();
              if (bounds.width === 0) return;
              const fraction = (event.clientX - bounds.left) / bounds.width;
              const index = Math.round(fraction * (plotted - 1));
              setActiveIndex(Math.max(0, Math.min(plotted - 1, index)));
            }}
            onPointerLeave={() => setActiveIndex(null)}
            onPointerCancel={() => setActiveIndex(null)}
          />
        )}
      </svg>
      {plotted > 0 && (
        <VisuallyHidden as="span" id={`${id}-keys`}>
          Use the arrow keys to explore months.
        </VisuallyHidden>
      )}
      <VisuallyHidden as="output">
        {active === undefined ? "" : `${monthLabel(active.month)}. ${activeLabel}.`}
      </VisuallyHidden>
      <p {...stylex.props(styles.meta)}>
        Source:{" "}
        <TextLink href="https://github.com/lachieh">My GitHub contribution calendar</TextLink>
      </p>
    </div>
  );
}
