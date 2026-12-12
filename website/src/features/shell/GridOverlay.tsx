import * as stylex from "@stylexjs/stylex";
import { useLocation } from "@tanstack/react-router";
import { media, page } from "@heywood.dev/ui/tokens/rhythm.stylex";
import { rhythm } from "@heywood.dev/ui/tokens/rhythm.stylex";

const styles = stylex.create({
  overlay: {
    position: "absolute",
    inset: 0,
    zIndex: 20,
    pointerEvents: "none",
    display: "grid",
    gridTemplateColumns: "inherit",
    columnGap: page.gutter,
    paddingInline: page.margin,
    backgroundImage: "linear-gradient(to bottom, rgba(188, 30, 81, 0.24) 1px, transparent 1px)",
    backgroundSize: `100% ${rhythm.step}`,
  },
  fullBleed: { paddingInline: 0 },
  field: {
    gridRow: 1,
    backgroundColor: "rgba(30, 99, 188, 0.05)",
    borderInlineWidth: 1,
    borderInlineStyle: "solid",
    borderInlineColor: "rgba(30, 99, 188, 0.32)",
  },
  first: { gridColumn: 1 },
  second: { gridColumn: 2, display: { default: null, [media.narrow]: "none" } },
  third: { gridColumn: 3, display: { default: null, [media.narrow]: "none" } },
});

export default function GridOverlay({ columns }: { columns: 1 | 2 | 3 }) {
  const search = useLocation({ select: (location) => location.searchStr });
  if (!new URLSearchParams(search).has("grid")) return null;

  return (
    <div
      aria-hidden="true"
      data-catalogue-grid=""
      {...stylex.props(styles.overlay, columns === 1 && styles.fullBleed)}
    >
      <div {...stylex.props(styles.field, styles.first)} />
      {columns >= 2 && <div {...stylex.props(styles.field, styles.second)} />}
      {columns === 3 && <div {...stylex.props(styles.field, styles.third)} />}
    </div>
  );
}
