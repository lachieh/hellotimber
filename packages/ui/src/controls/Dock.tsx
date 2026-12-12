import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentStyles } from "./instrument";
import { createContext, use, type ComponentProps, type ReactNode } from "react";

const styles = stylex.create({
  dock: {
    position: "absolute",
    inset: "0",
    display: "grid",
    gridTemplateColumns: {
      default: "minmax(0, 1fr) 344px",
      "@media (max-width: 759px)": "minmax(0, 1fr)",
    },
    transitionProperty: {
      default: "grid-template-columns",
      "@media (prefers-reduced-motion: reduce)": "none",
    },
    transitionDuration: {
      default: "220ms",
      "@media (prefers-reduced-motion: reduce)": "0s",
    },
    transitionTimingFunction: {
      default: "cubic-bezier(0.16, 1, 0.3, 1)",
      "@media (prefers-reduced-motion: reduce)": "ease",
    },
    gridTemplateRows: { default: null, "@media (max-width: 759px)": "minmax(0, 1fr) auto" },
  },
  closed: {
    gridTemplateColumns: {
      default: "minmax(0, 1fr) 44px",
      "@media (max-width: 759px)": "minmax(0, 1fr)",
    },
    gridTemplateRows: { default: null, "@media (max-width: 759px)": "minmax(0, 1fr) auto" },
  },
  panel: {
    display: "grid",
    gridTemplateRows: "auto minmax(0, 1fr)",
    minHeight: "0",
    minWidth: "0",
    borderLeftWidth: { default: "1px", "@media (max-width: 759px)": "0px" },
    borderLeftStyle: { default: "solid", "@media (max-width: 759px)": "none" },
    borderLeftColor: { default: instrument.line, "@media (max-width: 759px)": "currentColor" },
    backgroundColor: instrument.surface,
    overflow: "hidden",
    borderTopWidth: { default: null, "@media (max-width: 759px)": "1px" },
    borderTopStyle: { default: null, "@media (max-width: 759px)": "solid" },
    borderTopColor: { default: null, "@media (max-width: 759px)": instrument.line },
    borderRadius: { default: null, "@media (max-width: 759px)": "10px 10px 0 0" },
    boxShadow: { default: null, "@media (max-width: 759px)": "0 -8px 24px rgba(0, 0, 0, 0.45)" },
    maxHeight: { default: null, "@media (max-width: 759px)": "52dvh" },
  },
  bar: {
    display: "flex",
    alignItems: "center",
    gap: "4px",
    height: { default: "36px", "@media (max-width: 759px)": "44px" },
    paddingTop: "0",
    paddingRight: "4px",
    paddingBottom: "0",
    paddingLeft: "6px",
    borderBottomWidth: "1px",
    borderBottomStyle: "solid",
    borderBottomColor: instrument.line,
  },
  body: {
    overflowY: "auto",
    overscrollBehavior: "contain",
    minHeight: "0",
    display: { default: null, "[hidden]": "none" },
  },
  closedBar: {
    flexDirection: { default: "column-reverse", "@media (max-width: 759px)": "row" },
    justifyContent: "flex-end",
    height: { default: "auto", "@media (max-width: 759px)": "44px" },
    paddingTop: { default: "6px", "@media (max-width: 759px)": "0" },
    paddingRight: { default: "0", "@media (max-width: 759px)": "4px" },
    paddingBottom: { default: "6px", "@media (max-width: 759px)": "0" },
    paddingLeft: { default: "0", "@media (max-width: 759px)": "6px" },
    gap: "6px",
    borderBottomWidth: "0px",
    borderBottomStyle: "none",
    borderBottomColor: "currentColor",
  },
  toggle: {
    transform: { default: null, "@media (max-width: 759px)": "rotate(-90deg)" },
  },
  openPanel: {
    height: { default: null, "@media (max-width: 759px)": "52dvh" },
  },
});

export const DockContext = createContext(true);

export function Dock({
  open,
  children,
  style,
}: {
  open: boolean;
  children: ReactNode;
  style?: StyleXStyles;
}) {
  return (
    <DockContext value={open}>
      <div
        {...stylex.props(
          instrumentStyles.element,
          styles.dock,
          !open && styles.closed,
          instrumentStyles.motion,
          style,
        )}
      >
        {children}
      </div>
    </DockContext>
  );
}
export function Panel({
  style,
  ...props
}: Omit<ComponentProps<"aside">, "className" | "style"> & { style?: StyleXStyles }) {
  const open = use(DockContext);
  return (
    <aside
      {...props}
      {...stylex.props(
        instrumentStyles.element,
        styles.panel,
        open && styles.openPanel,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
export function PanelBar({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  const open = use(DockContext);
  return (
    <div
      {...stylex.props(
        instrumentStyles.element,
        styles.bar,
        !open && styles.closedBar,
        instrumentStyles.motion,
        style,
      )}
    >
      {children}
    </div>
  );
}
export function PanelBody({
  style,
  ...props
}: Omit<ComponentProps<"div">, "className" | "style" | "hidden"> & { style?: StyleXStyles }) {
  const open = use(DockContext);
  return (
    <div
      {...props}
      hidden={!open}
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.scrollbar,
        styles.body,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
export const panelToggleStyle = styles.toggle;
