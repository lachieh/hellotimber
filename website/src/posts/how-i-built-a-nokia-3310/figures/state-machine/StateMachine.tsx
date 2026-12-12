import type { StyleXStyles } from "@stylexjs/stylex";
import * as stylex from "@stylexjs/stylex";
import { color } from "@heywood.dev/ui/tokens/color.stylex";
import { page } from "@heywood.dev/ui/tokens/rhythm.stylex";
import type { ReactNode } from "react";
import type { FigureFirmware } from "../live-phone/figure-phone";
import { focusPath, pathAndAncestors, type MachineNode } from "./machine";
import { Figure } from "@heywood.dev/ui/figures/Figure";
import { Keypad } from "../../../../features/phone/components/Keypad";
import { LcdScreen } from "../../../../features/phone/components/Lcd";
import { FigurePhoneProvider, useFigurePhoneContext } from "../live-phone/use-figure-phone";
import { PhoneFrame, PhoneExplanation } from "../../../../features/phone/components/PhoneFrame";

const styles = stylex.create({
  tree: { fontSize: page.label, lineHeight: 1.35 },
  list: { margin: 0, padding: 0, listStyle: "none" },
  branch: {
    marginLeft: "0.25rem",
    paddingLeft: "0.875rem",
    borderLeftWidth: 1,
    borderLeftStyle: "solid",
    borderLeftColor: color.hairline,
  },
  node: {
    position: "relative",
    display: "inline-flex",
    gap: "0.5rem",
    paddingBlock: "0.1875rem",
    paddingInline: 0,
    color: color.ink2,
  },
  onPath: { color: color.ink },
  // The catalogue's signal square marks the highlighted item or current screen.
  focused: {
    color: color.ink,
    "::before": {
      content: '""',
      position: "absolute",
      left: "-0.875rem",
      top: "50%",
      width: "0.4375rem",
      height: "0.4375rem",
      translate: "-50% -50%",
      backgroundColor: color.signal,
    },
  },
  standby: { "::before": { left: "-0.625rem" } },
  number: { minWidth: "1.75rem", fontVariantNumeric: "tabular-nums" },
  wait: { paddingTop: "0.25rem", paddingInlineStart: "0.875rem", color: color.ink2 },
});

function Branch({
  nodes,
  focus,
  onPath,
}: {
  nodes: readonly MachineNode[];
  focus: string;
  onPath: ReadonlySet<string>;
}) {
  return (
    <ol {...stylex.props(styles.list, styles.branch)}>
      {nodes.map((node) => (
        <li key={node.path} aria-current={node.path === focus ? "location" : undefined}>
          <span
            {...stylex.props(
              styles.node,
              onPath.has(node.path) && styles.onPath,
              node.path === focus && styles.focused,
            )}
          >
            <span {...stylex.props(styles.number)}>{node.number}</span>
            {node.label}
          </span>
          {node.children.length > 0 && (
            <Branch nodes={node.children} focus={focus} onPath={onPath} />
          )}
        </li>
      ))}
    </ol>
  );
}

function StateMachineBody({ depth = 2 }: { depth?: number }) {
  const phone = useFigurePhoneContext();
  const tree = phone.figure?.tree(depth);
  const focus = tree !== undefined && phone.state !== undefined ? focusPath(phone.state, tree) : "";
  const onPath = new Set(pathAndAncestors(phone.state?.path ?? ""));
  return (
    <PhoneExplanation ref={phone.frameRef}>
      <PhoneFrame>
        <LcdScreen label="A live Nokia 3310 screen; the diagram follows it" />
        <Keypad />
      </PhoneFrame>
      <div {...stylex.props(styles.tree)} aria-label="The menu as states">
        <ol {...stylex.props(styles.list)}>
          <li>
            <span
              {...stylex.props(
                styles.node,
                styles.onPath,
                focus === "standby" && styles.focused,
                focus === "standby" && styles.standby,
              )}
            >
              Standby
            </span>
            <ol {...stylex.props(styles.list, styles.branch)}>
              <li>
                <span {...stylex.props(styles.node, onPath.has("menu") && styles.onPath)}>
                  Menu
                </span>
                {tree === undefined ? (
                  <p {...stylex.props(styles.wait)}>The tree draws once the phone is on.</p>
                ) : (
                  <Branch nodes={tree} focus={focus} onPath={onPath} />
                )}
              </li>
            </ol>
          </li>
        </ol>
      </div>
    </PhoneExplanation>
  );
}

/**
 * The firmware's real menu tree beside a live LCD: press keys and the state the phone is in (or
 * the item it has highlighted) is marked as it moves. `depth` levels of the tree are drawn.
 */
export function StateMachine({
  firmware = "home",
  start,
  caption,
  style,
  ...props
}: Parameters<typeof StateMachineBody>[0] & {
  caption: ReactNode;
  style?: StyleXStyles;
  firmware?: FigureFirmware;
  start?: string;
}) {
  return (
    <Figure caption={caption} style={style}>
      <FigurePhoneProvider firmware={firmware} start={start}>
        <StateMachineBody {...props} />
      </FigurePhoneProvider>
    </Figure>
  );
}
