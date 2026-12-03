import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useContributionHistory } from "./contributions/context";
import {
  contributionNumber as number,
  contributionPlot,
  monthLabel,
  PLOT_HEIGHT,
} from "./commit-history-plot";
import { Figure } from "../../../components/Figure";
import "./commit-history.css";

export function CommitHistory({ caption }: { caption: ReactNode }) {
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
    <Figure kind="commit-history" caption={caption} label="GitHub contribution history">
      <div className="fig-commits" ref={frame}>
        <p className="fig-commits__total">
          Lifetime GitHub contributions: <strong>{number.format(history.total)}</strong>
        </p>
        <svg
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
              <line className="fig-commits__rule" x1={left} x2={right} y1={y} y2={y} />
              <text x={left - 8} y={y + 4} textAnchor="end">
                {number.format(count)}
              </text>
            </g>
          ))}
          <polyline className="fig-commits__line" points={plot.line} />
          {plot.years.map(({ month, x }) => (
            <text key={month} x={x} y={166} textAnchor="middle">
              {month.slice(0, 4)}
            </text>
          ))}
          {plot.range !== undefined && (
            <>
              <text x={left} y={166}>
                {plot.range.first}
              </text>
              <text x={right} y={166} textAnchor="end">
                {plot.range.last}
              </text>
            </>
          )}
          {plot.tip !== undefined && (
            <circle className="fig-commits__now" cx={plot.tip.x} cy={plot.tip.y} r="3" />
          )}
          {active !== undefined && (
            <g className="fig-commits__readout" aria-hidden="true">
              <line
                className="fig-commits__guide"
                x1={active.x}
                x2={active.x}
                y1={top}
                y2={bottom}
                strokeWidth={0.5}
                vectorEffect="non-scaling-stroke"
              />
              <circle className="fig-commits__now" cx={active.x} cy={active.y} r="3" />
              <text x={readoutX} y={top + 12} textAnchor="middle">
                {monthLabel(active.month)}
                <tspan x={readoutX} dy="15">
                  {activeLabel}
                </tspan>
              </text>
            </g>
          )}
          {plotted > 0 && (
            <rect
              className="fig-commits__hit-area"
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
          <span id={`${id}-keys`} className="sr-only">
            Use the arrow keys to explore months.
          </span>
        )}
        <output className="sr-only">
          {active === undefined ? "" : `${monthLabel(active.month)}. ${activeLabel}.`}
        </output>
        <p className="fig-commits__meta">
          Source: <a href="https://github.com/lachieh">My GitHub contribution calendar</a>
        </p>
      </div>
    </Figure>
  );
}
