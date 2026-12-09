import * as stylex from "@stylexjs/stylex";
import { instrument, instrumentFont } from "@hellotimber/instrument-ui/tokens.stylex";
import { instrumentStyles } from "@hellotimber/instrument-ui/controls/instrument";
import { jumpMarker } from "@hellotimber/instrument-ui/controls/markers.stylex";
import { NumberText } from "@hellotimber/instrument-ui/controls/Readout";
import { Chevron } from "@hellotimber/instrument-ui/controls/Section";
import { Hint } from "@hellotimber/instrument-ui/controls/Hint";
import { Led, Readout, Readouts } from "@hellotimber/instrument-ui/controls/Readout";
import { IconButton } from "@hellotimber/instrument-ui/controls/Button";
import { stockMenuFor } from "@hellotimber/nokia-os";
import { STOCK_DEFAULT_SIM } from "@hellotimber/nokia-kit/system/security";
import { Copy, CornerDownRight, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@hellotimber/instrument-ui/controls/Icon";
import { Section } from "@hellotimber/instrument-ui/controls/Section";
import { formatElapsed, logAsText, type LogEntry } from "./event-log";
import { ancestorPaths, menuTree, type TreeNode } from "./menu-tree";
import { useLive } from "./live";
import { batteryBars, signalBars } from "./world";
import type { EmulatorState, Emulator } from "./emulator";

const styles = stylex.create({
  depth: (depth: number) => ({ paddingLeft: depth * 14 }),
  lcd: {
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: instrument.line,
    borderRadius: "4px",
    backgroundColor: instrument.bg,
  },
  caption: {
    paddingTop: "5px",
    paddingRight: "8px",
    paddingBottom: "5px",
    paddingLeft: "8px",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: instrument.line,
    color: instrument.text3,
    fontSize: "11px",
  },
  text: {
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    paddingTop: "8px",
    paddingRight: "8px",
    paddingBottom: "8px",
    paddingLeft: "8px",
    minHeight: "4.6em",
    color: instrument.signal,
    fontFamily: instrumentFont.mono,
    fontSize: "11px",
    lineHeight: 1.5,
    whiteSpace: "pre-wrap",
  },
  tree: {
    marginTop: "0",
    marginRight: "-8px",
    marginBottom: "0",
    marginLeft: "-8px",
  },
  level: {
    marginTop: "0",
    marginRight: "0",
    marginBottom: "0",
    marginLeft: "0",
    paddingTop: "0",
    paddingRight: "0",
    paddingBottom: "0",
    paddingLeft: "0",
    listStyle: "none",
  },
  row: {
    display: "flex",
    alignItems: "center",
    height: "24px",

    borderRadius: "3px",
    backgroundColor: { default: null, ":hover": instrument.surface2 },
  },
  here: {
    backgroundColor: instrument.signalDim,
  },
  disclose: {
    flex: "none",
    display: "grid",
    placeItems: "center",
    width: "20px",
    height: "20px",
    paddingTop: "0",
    paddingRight: "0",
    paddingBottom: "0",
    paddingLeft: "0",
    borderWidth: "0px",
    borderStyle: "none",
    borderColor: "currentColor",
    backgroundColor: "transparent",
    backgroundPosition: "0px 0px",
    cursor: "pointer",
  },
  jump: {
    display: "flex",
    alignItems: "center",
    gap: "8px",
    flex: "1",
    minWidth: "0",
    height: "22px",
    paddingTop: "0",
    paddingRight: "6px",
    paddingBottom: "0",
    paddingLeft: "0",
    borderWidth: "0px",
    borderStyle: "none",
    borderColor: "currentColor",
    backgroundColor: "transparent",
    backgroundPosition: "0px 0px",
    color: { default: instrument.text, ":disabled": instrument.text2 },
    fontWeight: 400,
    fontSize: "12px",
    lineHeight: 1,
    fontFamily: instrumentFont.sans,
    fontKerning: "auto",
    textAlign: "left",
    cursor: { default: "pointer", ":disabled": "default" },
  },
  number: {
    flex: "none",
    minWidth: "2.6em",
    color: instrument.text3,
  },
  pathNumber: {
    color: instrument.signal,
  },
  label: {
    flex: "1",
    minWidth: "0",
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  },
  jumpIcon: {
    flex: "none",
    opacity: {
      default: 0,
      [stylex.when.ancestor(":hover:not(:disabled)", jumpMarker)]: 1,
      [stylex.when.ancestor(":focus-visible", jumpMarker)]: 1,
    },
    color: instrument.text3,
    transitionProperty: { default: "opacity", "@media (prefers-reduced-motion: reduce)": "none" },
    transitionDuration: { default: "120ms", "@media (prefers-reduced-motion: reduce)": "0s" },
    transitionTimingFunction: {
      default: "ease-out",
      "@media (prefers-reduced-motion: reduce)": "ease",
    },
  },
  log: {
    marginTop: "0",
    marginRight: "-14px",
    marginBottom: "-14px",
    marginLeft: "-14px",
    paddingTop: "4px",
    paddingRight: "0",
    paddingBottom: "4px",
    paddingLeft: "0",
    maxHeight: "260px",
    overflowY: "auto",
    listStyle: "none",
    borderTopWidth: "1px",
    borderTopStyle: "solid",
    borderTopColor: instrument.line,
    backgroundColor: instrument.bg,
    fontFamily: instrumentFont.mono,
    fontSize: "11px",
    lineHeight: "18px",
  },
  entry: {
    display: "grid",
    gridTemplateColumns: "66px 46px minmax(0, 1fr)",
    gap: "6px",
    paddingTop: "0",
    paddingRight: "14px",
    paddingBottom: "0",
    paddingLeft: "14px",
    backgroundColor: { default: null, ":nth-child(even)": "rgba(255, 255, 255, 0.015)" },
  },
  time: {
    color: instrument.text3,
    fontVariantNumeric: "tabular-nums",
  },
  kind: {
    color: instrument.text2,
  },
  keyKind: {
    color: instrument.signal,
  },
  entryText: {
    color: instrument.text,
    overflowWrap: "anywhere",
  },
  warning: {
    color: instrument.amber,
  },
});

export function Inspector({ emulator, state }: { emulator: Emulator; state: EmulatorState }) {
  const [open, setOpen] = useState({ machine: true, tree: true, log: true });
  const toggle = (key: keyof typeof open) => () =>
    setOpen((prev) => ({ ...prev, [key]: !prev[key] }));
  return (
    <>
      <Section title="Machine" open={open.machine} onToggle={toggle("machine")}>
        <Machine state={state} />
      </Section>
      <Section title="Menu tree" open={open.tree} onToggle={toggle("tree")}>
        <MenuTree
          path={state.machine.path}
          disabled={!state.machine.poweredOn}
          onJump={(path) => emulator.navigate(path)}
        />
      </Section>
      <Section
        title="Event log"
        open={open.log}
        onToggle={toggle("log")}
        actions={
          <>
            <IconButton
              type="button"
              aria-label="Copy the event log"
              title="Copy"
              onClick={() => void navigator.clipboard?.writeText(logAsText(state.log))}
            >
              <Icon icon={Copy} />
            </IconButton>
            <IconButton
              type="button"
              aria-label="Clear the event log"
              title="Clear"
              onClick={() => emulator.clearLog()}
            >
              <Icon icon={Trash2} />
            </IconButton>
          </>
        }
      >
        <EventLog log={state.log} />
      </Section>
    </>
  );
}

function Machine({ state }: { state: EmulatorState }) {
  const live = useLive(state.runtime);
  const { machine, world } = state;
  return (
    <>
      <Readouts>
        <Readout
          label="Power"
          value={machine.poweredOn ? "on" : state.status === "starting" ? "starting" : "off"}
        >
          <Led on={machine.poweredOn} label="Power" />
        </Readout>
        <Readout label="Path" value={machine.path} />
        <Readout label="Screen" value={machine.kind} />
        <Readout label="Display LED" value={live.display ? "lit" : "dark"}>
          <Led on={live.display} label="Display LED" />
        </Readout>
        <Readout label="Keypad LED" value={live.keypad ? "lit" : "dark"}>
          <Led on={live.keypad} label="Keypad LED" />
        </Readout>
        <Readout
          label="Signal"
          value={`${signalBars(world.signalDbm)}/4`}
          unit="bars"
          warn={signalBars(world.signalDbm) === 0}
        />
        <Readout
          label="Battery"
          value={`${batteryBars(world.batteryPercent)}/4`}
          unit="bars"
          warn={batteryBars(world.batteryPercent) === 0}
        />
        <Readout label="LCD frames" value={live.frames.toLocaleString("en-US")} />
      </Readouts>
      <figure {...stylex.props(instrumentStyles.element, styles.lcd, instrumentStyles.motion)}>
        <figcaption
          {...stylex.props(instrumentStyles.element, styles.caption, instrumentStyles.motion)}
        >
          LCD text
        </figcaption>
        <pre
          aria-live="polite"
          {...stylex.props(instrumentStyles.element, styles.text, instrumentStyles.motion)}
        >
          {machine.text || "(blank)"}
        </pre>
      </figure>
    </>
  );
}

function MenuTree({
  path,
  disabled,
  onJump,
}: {
  path: string;
  disabled: boolean;
  onJump: (path: string) => void;
}) {
  const tree = useMemo(() => menuTree(stockMenuFor(STOCK_DEFAULT_SIM)), []);
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set());
  // The phone's own position opens its branch.
  useEffect(() => {
    if (!path.startsWith("menu/")) return;
    setExpanded((prev) => {
      const missing = ancestorPaths(path).filter((p) => !prev.has(p));
      return missing.length === 0 ? prev : new Set([...prev, ...missing]);
    });
  }, [path]);
  const toggle = (node: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(node)) next.delete(node);
      else next.add(node);
      return next;
    });
  const render = (nodes: readonly TreeNode[], depth: number) => (
    <ul
      role={depth === 0 ? undefined : "group"}
      {...stylex.props(instrumentStyles.element, styles.level, instrumentStyles.motion)}
    >
      {nodes.map((node) => {
        const isOpen = expanded.has(node.path);
        const here = node.path === path;
        const onPath = !here && path.startsWith(`${node.path}/`);
        return (
          <li key={node.path} {...stylex.props(instrumentStyles.element, instrumentStyles.motion)}>
            <div
              {...stylex.props(
                instrumentStyles.element,
                styles.row,
                here && styles.here,
                styles.depth(depth),
                instrumentStyles.motion,
              )}
            >
              {node.children.length > 0 ? (
                <button
                  type="button"
                  aria-expanded={isOpen}
                  aria-label={`${isOpen ? "Collapse" : "Expand"} ${node.label}`}
                  onClick={() => toggle(node.path)}
                  {...stylex.props(
                    instrumentStyles.element,
                    instrumentStyles.focus,
                    styles.disclose,
                    instrumentStyles.motion,
                  )}
                >
                  <Chevron open={isOpen} />
                </button>
              ) : (
                <span
                  aria-hidden="true"
                  {...stylex.props(
                    instrumentStyles.element,
                    styles.disclose,
                    instrumentStyles.motion,
                  )}
                />
              )}
              <button
                type="button"
                disabled={disabled}
                aria-current={here ? "location" : undefined}
                title={`Jump the phone to ${node.path}`}
                onClick={() => onJump(node.path)}
                {...stylex.props(
                  instrumentStyles.element,
                  instrumentStyles.focus,
                  jumpMarker,
                  styles.jump,
                  instrumentStyles.motion,
                )}
              >
                <NumberText style={[styles.number, (here || onPath) && styles.pathNumber]}>
                  {node.number}
                </NumberText>
                <span
                  {...stylex.props(instrumentStyles.element, styles.label, instrumentStyles.motion)}
                >
                  {node.label}
                </span>
                <Icon icon={CornerDownRight} size={12} style={styles.jumpIcon} />
              </button>
            </div>
            {isOpen && node.children.length > 0 && render(node.children, depth + 1)}
          </li>
        );
      })}
    </ul>
  );
  return (
    <nav
      aria-label="Stock menu"
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.scrollbar,
        styles.tree,
        instrumentStyles.motion,
      )}
    >
      {render(tree, 0)}
      {disabled && <Hint>Jumps work once the phone is on.</Hint>}
    </nav>
  );
}

function EventLog({ log }: { log: readonly LogEntry[] }) {
  const list = useRef<HTMLOListElement>(null);
  const pinned = useRef(true);
  useLayoutEffect(() => {
    const element = list.current;
    if (element && pinned.current) element.scrollTop = element.scrollHeight;
  }, [log]);
  if (log.length === 0) return <Hint>Press a key or change the world.</Hint>;
  return (
    <ol
      ref={list}
      aria-label="Events, oldest first"
      tabIndex={0}
      onScroll={(event) => {
        const element = event.currentTarget;
        pinned.current = element.scrollHeight - element.scrollTop - element.clientHeight < 8;
      }}
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.focus,
        instrumentStyles.scrollbar,
        styles.log,
        instrumentStyles.motion,
      )}
    >
      {log.map((entry) => (
        <li
          key={entry.id}
          {...stylex.props(instrumentStyles.element, styles.entry, instrumentStyles.motion)}
        >
          <span {...stylex.props(instrumentStyles.element, styles.time, instrumentStyles.motion)}>
            {formatElapsed(entry.at)}
          </span>
          <span
            {...stylex.props(
              instrumentStyles.element,
              styles.kind,
              entry.kind === "key" && styles.keyKind,
              entry.warn && styles.warning,
              instrumentStyles.motion,
            )}
          >
            {entry.kind}
          </span>
          <span
            {...stylex.props(
              instrumentStyles.element,
              styles.entryText,
              entry.warn && styles.warning,
              instrumentStyles.motion,
            )}
          >
            {entry.text}
          </span>
        </li>
      ))}
    </ol>
  );
}
