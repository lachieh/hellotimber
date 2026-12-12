import { fields, rhythm } from "@hellotimber/ui/tokens/rhythm.stylex";
import { type as typography } from "@hellotimber/ui/tokens/font.stylex";
import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { REPOSITORIES } from "../content/links";
import { updateSettings, useSettings } from "@hellotimber/browser-phone/settings";
import { color } from "@hellotimber/ui/tokens/color.stylex";
import { media } from "@hellotimber/ui/tokens/rhythm.stylex";
import { Catalogue, Masthead } from "./Catalogue";
import { Contents, ContentsMenu } from "./Contents";
import { TextLink } from "./Link";
import { SoundSwitch } from "@hellotimber/ui/controls/SoundSwitch";

const styles = stylex.create({
  page: {
    gridTemplateColumns: {
      default: `${fields.index} minmax(0, 1fr)`,
      [media.narrow]: "minmax(0, 1fr)",
    },
    gridTemplateRows: { default: "auto auto 1fr", [media.narrow]: "auto auto 1fr" },
    gridTemplateAreas: {
      default: '"head head" "index main" "colophon main"',
      [media.narrow]: '"head" "main" "colophon"',
    },
  },
  colophon: {
    gridArea: "colophon",
    position: "relative",
    zIndex: 2,
    display: "grid",
    gap: rhythm.two,
    justifyItems: "start",
    marginTop: { default: rhythm.eight, [media.narrow]: rhythm.seven },
    paddingTop: rhythm.two,
    boxShadow: `inset 0 1px ${color.hairline}`,
    fontSize: typography.label,
    lineHeight: rhythm.three,
  },
  links: { display: "grid", gap: rhythm.step },
});

function Colophon() {
  const { muted } = useSettings();
  return (
    <footer {...stylex.props(styles.colophon)}>
      <SoundSwitch checked={!muted} onChange={() => updateSettings({ muted: !muted })} />
      <ul {...stylex.props(styles.links)}>
        <li>
          <TextLink href={REPOSITORIES.source.href}>Source</TextLink>
        </li>
      </ul>
    </footer>
  );
}

export function SiteCatalogue({
  children,
  style,
  columns,
}: {
  children: ReactNode;
  style?: StyleXStyles;
  columns?: 3;
}) {
  return (
    <Catalogue columns={columns} style={[styles.page, style]}>
      <Masthead>
        <ContentsMenu />
      </Masthead>
      <Contents />
      {children}
      <Colophon />
    </Catalogue>
  );
}
