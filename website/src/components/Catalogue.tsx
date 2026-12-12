import { CatalogueMainContext } from "@hellotimber/ui/layout/Display";
// The catalogue page (website/DESIGN.md): one grid every page of the site sets its columns on, the
// running head across its top, and the column the page's own content reads in.
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles, CompiledStyles } from "@stylexjs/stylex";
import { lazy, Suspense, type ComponentProps, type ReactNode } from "react";
import { site } from "../content/site";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { media, page } from "@hellotimber/ui/tokens/rhythm.stylex";
import { ClientOnly } from "@tanstack/react-router";
import { rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
import { RouteLink } from "./Link";

const GridOverlay = import.meta.env.DEV ? lazy(() => import("./GridOverlay")) : null;

const styles = stylex.create({
  page: {
    position: "relative",
    isolation: "isolate",
    display: "grid",
    columnGap: page.gutter,
    alignItems: "start",
    minHeight: "100svh",
    paddingTop: 0,
    paddingInline: page.margin,
    paddingBottom: rhythm.eight,
  },
  head: {
    gridArea: "head",
    // On narrow screens the name and line stack on the left, the contents toggle on the right,
    // its list dropping over the page beneath the rule.
    position: { default: null, [media.narrow]: "relative" },
    zIndex: { default: null, [media.narrow]: 3 },
    display: "grid",
    gridTemplateColumns: { default: "subgrid", [media.narrow]: "minmax(0, 1fr) auto" },
    alignItems: { default: "baseline", [media.narrow]: "center" },
    columnGap: { default: null, [media.narrow]: "1rem" },
    marginBottom: { default: rhythm.seven, [media.narrow]: rhythm.two },
    paddingTop: { default: rhythm.three, [media.narrow]: rhythm.step },
    paddingBottom: { default: rhythm.two, [media.narrow]: rhythm.step },
    boxShadow: `inset 0 -1px ${color.ink}`,
    fontSize: typography.label,
    lineHeight: rhythm.three,
  },
  name: {
    fontWeight: 600,
  },
  line: {
    gridColumn: { default: "2 / -1", [media.narrow]: 1 },
    color: color.ink2,
  },
  main: {
    gridArea: "main",
    position: "relative",
    zIndex: 2,
    minWidth: 0,
  },
});

/**
 * The page's grid. A page gives its own columns and areas in `style` (`head` and `main` are the
 * two every page has) and composes `<Masthead />`, `<CatalogueMain>` and its own parts inside.
 */
export function Catalogue({
  style,
  children,
  columns = 2,
  ...props
}: Omit<ComponentProps<"div">, "className" | "style"> & {
  style?: StyleXStyles | CompiledStyles;
  columns?: 1 | 2 | 3;
}) {
  return (
    <div {...props} {...stylex.props(styles.page, style)}>
      {children}
      {GridOverlay !== null && (
        <ClientOnly>
          <Suspense fallback={null}>
            <GridOverlay columns={columns} />
          </Suspense>
        </ClientOnly>
      )}
    </div>
  );
}

/** The running head: the site's name, home, and who it belongs to; `children` (the contents) go
 *  at its end. */
export function Masthead({ children }: { children?: ReactNode }) {
  return (
    <header {...stylex.props(styles.head)}>
      <RouteLink to="/" bare style={styles.name}>
        {site.name}
      </RouteLink>
      <p {...stylex.props(styles.line)}>{site.tagline}</p>
      {children}
    </header>
  );
}

/** True inside `<CatalogueMain>`: a `<Display>` there lines its capitals up with the row's top. */

/** The page's content column. */
export function CatalogueMain({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return (
    <main {...stylex.props(styles.main, style)}>
      <CatalogueMainContext value={true}>{children}</CatalogueMainContext>
    </main>
  );
}
