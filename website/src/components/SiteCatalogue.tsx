import * as stylex from "@stylexjs/stylex";
import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { REPOSITORIES } from "../content/links";
import { updateSettings, useSettings } from "@hellotimber/browser-phone/settings";
import { color, media, page } from "@hellotimber/instrument-ui/tokens.stylex";
import { Catalogue, Masthead } from "./Catalogue";
import { Contents, ContentsMenu } from "./Contents";
import { TextLink } from "./Link";
import { SoundSwitch } from "./SoundSwitch";

const styles = stylex.create({
  page: {
    gridTemplateColumns: { default: "11rem minmax(0, 1fr)", [media.narrow]: "minmax(0, 1fr)" },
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
    gap: "0.75rem",
    justifyItems: "start",
    marginTop: { default: "3rem", [media.narrow]: "2.5rem" },
    paddingTop: "0.75rem",
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.hairline,
    fontSize: page.label,
    lineHeight: 1.35,
  },
  links: { display: "grid", gap: "0.375rem" },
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

export function SiteCatalogue({ children, style }: { children: ReactNode; style?: StyleXStyles }) {
  return (
    <Catalogue style={[styles.page, style]}>
      <Masthead>
        <ContentsMenu />
      </Masthead>
      <Contents />
      {children}
      <Colophon />
    </Catalogue>
  );
}
