import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { Catalogue, CatalogueMain, Masthead } from "../../components/Catalogue";
import { Contents, ContentsMenu } from "../../components/Contents";
import { TextLink } from "../../components/Link";
import { SoundSwitch } from "../../components/SoundSwitch";
import { REPOSITORIES } from "../../content/links";
import { updateSettings, useSettings } from "../../settings";
import { color, media, page } from "../../tokens.stylex";
import { PhoneExhibit } from "./PhoneExhibit";
import type { HomeView } from "./view";
import { HomeViewContext } from "./view-context";

const styles = stylex.create({
  home: {
    // Browsers cannot report physical screen size. CSS inches approximate the 113 mm phone.
    "--ppi": {
      default: "110",
      "@media (pointer: fine) and (min-resolution: 2dppx)": "120",
      "@media (pointer: coarse)": "160",
      "@media (pointer: coarse) and (min-width: 600px) and (min-height: 600px)": "132",
    },
    "--real-phone": "calc(var(--ppi) * 4.45px)",
    // The handset spans 0.87 of the stage (stage-frame.ts DESK_FIT).
    "--stage": {
      default: "min(calc(100svh - 10rem), calc(var(--real-phone) / 0.87))",
      [media.narrow]: `min(70svh, calc(var(--real-phone) / 0.87), calc((100vw - 2 * ${page.margin}) / 0.55))`,
    },
    gridTemplateColumns: { default: "11rem auto minmax(0, 1fr)", [media.narrow]: "minmax(0, 1fr)" },
    gridTemplateRows: { default: "auto auto 1fr", [media.narrow]: "none" },
    gridTemplateAreas: {
      default: '"head head head" "index exhibit main" "colophon exhibit main"',
      [media.narrow]: '"head" "exhibit" "main" "colophon"',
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

export function Home({ view, children }: { view: HomeView | undefined; children: ReactNode }) {
  return (
    <Catalogue style={styles.home}>
      <Masthead>
        <ContentsMenu />
      </Masthead>
      <Contents />
      <PhoneExhibit view={view} />
      <CatalogueMain>
        <HomeViewContext.Provider value={view}>{children}</HomeViewContext.Provider>
      </CatalogueMain>
      <Colophon />
    </Catalogue>
  );
}
