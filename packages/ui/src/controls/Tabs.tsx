import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import { instrument } from "../tokens/color.stylex";
import { instrumentFont } from "../tokens/font.stylex";
import { instrumentStyles } from "./instrument";
import { createContext, use, type ComponentProps, type ReactNode } from "react";
import { DockContext, PanelBody } from "./Dock";

const styles = stylex.create({
  list: {
    display: "flex",
    gap: "2px",
    flex: "1",
    minWidth: "0",
  },
  tab: {
    position: "relative",
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    height: { default: "28px", "@media (max-width: 759px)": "32px" },
    paddingTop: "0",
    paddingRight: "9px",
    paddingBottom: "0",
    paddingLeft: "9px",
    borderWidth: "0px",
    borderStyle: "none",
    borderColor: "currentColor",
    borderRadius: { default: "4px", ":focus-visible": "2px" },
    backgroundColor: { default: "transparent", ":hover": instrument.surface2 },
    backgroundPositionX: { default: "0px", ":hover": "0%" },
    backgroundPositionY: { default: "0px", ":hover": "0%" },
    color: { default: instrument.text2, ":hover": instrument.text },
    fontWeight: 500,
    fontSize: "12px",
    lineHeight: 1,
    fontFamily: instrumentFont.sans,
    fontKerning: "auto",
    cursor: "pointer",
    transitionProperty: "color, background-color",
    transitionDuration: "120ms, 120ms",
    transitionTimingFunction: "ease-out, ease-out",
  },
  selected: {
    backgroundPositionX: "0%",
    backgroundPositionY: "0%",
    color: instrument.text,
    backgroundColor: instrument.surface3,
    "::after": {
      content: '""',
      position: "absolute",
      left: "9px",
      right: "9px",
      bottom: "-4px",
      height: "1px",
      backgroundColor: instrument.signal,
    },
  },
  closedList: {
    flexDirection: { default: "column", "@media (max-width: 759px)": "row" },
    alignItems: "center",
    flex: { default: "none", "@media (max-width: 759px)": "1" },
  },
  closedTab: {
    width: { default: "30px", "@media (max-width: 759px)": "auto" },
    paddingTop: { default: "0", "@media (max-width: 759px)": "0" },
    paddingRight: { default: "0", "@media (max-width: 759px)": "9px" },
    paddingBottom: { default: "0", "@media (max-width: 759px)": "0" },
    paddingLeft: { default: "0", "@media (max-width: 759px)": "9px" },
    justifyContent: "center",
  },
  closedLabel: {
    position: { default: "absolute", "@media (max-width: 759px)": "static" },
    width: { default: "1px", "@media (max-width: 759px)": "auto" },
    height: { default: "1px", "@media (max-width: 759px)": "auto" },
    overflow: "hidden",
    clip: { default: "rect(0, 0, 0, 0)", "@media (max-width: 759px)": "auto" },
  },
});

const TabsContext = createContext({ selected: "" });
export function Tabs({ selected, children }: { selected: string; children: ReactNode }) {
  return <TabsContext value={{ selected }}>{children}</TabsContext>;
}
export function TabList({
  style,
  ...props
}: Omit<ComponentProps<"div">, "className" | "style"> & { style?: StyleXStyles }) {
  const open = use(DockContext);
  return (
    <div
      {...props}
      {...stylex.props(
        instrumentStyles.element,
        styles.list,
        !open && styles.closedList,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
export function Tab({
  value,
  style,
  ...props
}: Omit<ComponentProps<"button">, "className" | "style" | "aria-selected" | "tabIndex"> & {
  value: string;
  style?: StyleXStyles;
}) {
  const { selected } = use(TabsContext);
  const open = use(DockContext);
  return (
    <button
      {...props}
      aria-selected={open && selected === value}
      tabIndex={selected === value ? 0 : -1}
      {...stylex.props(
        instrumentStyles.element,
        instrumentStyles.focus,
        styles.tab,
        open && selected === value && styles.selected,
        !open && styles.closedTab,
        instrumentStyles.motion,
        style,
      )}
    />
  );
}
export function TabLabel({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  const open = use(DockContext);
  return (
    <span
      {...stylex.props(
        instrumentStyles.element,
        !open && styles.closedLabel,
        instrumentStyles.motion,
        style,
      )}
    >
      {children}
    </span>
  );
}
export function TabPanel({ children }: { children: ReactNode }) {
  const { selected } = use(TabsContext);
  return (
    <PanelBody id="emu-tabpanel" role="tabpanel" aria-labelledby={`emu-tab-${selected}`}>
      {children}
    </PanelBody>
  );
}

export function TabContent({ value, children }: { value: string; children: ReactNode }) {
  const { selected } = use(TabsContext);
  return selected === value ? children : null;
}
