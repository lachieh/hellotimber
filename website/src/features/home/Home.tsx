import { fields } from "@hellotimber/ui/tokens/rhythm.stylex";
import * as stylex from "@stylexjs/stylex";
import type { ReactNode } from "react";
import { CatalogueMain } from "../../components/Catalogue";
import { SiteCatalogue } from "../../components/SiteCatalogue";
import { media, page } from "@hellotimber/ui/tokens/rhythm.stylex";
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
    gridTemplateColumns: {
      default: `${fields.index} calc(var(--stage) * 0.55) minmax(0, 1fr)`,
      [media.narrow]: "minmax(0, 1fr)",
    },
    gridTemplateRows: { default: "auto auto 1fr", [media.narrow]: "none" },
    gridTemplateAreas: {
      default: '"head head head" "index exhibit main" "colophon exhibit main"',
      [media.narrow]: '"head" "exhibit" "main" "colophon"',
    },
  },
});

export function Home({ view, children }: { view: HomeView | undefined; children: ReactNode }) {
  return (
    <SiteCatalogue columns={3} style={styles.home}>
      <PhoneExhibit view={view} />
      <CatalogueMain>
        <HomeViewContext.Provider value={view}>{children}</HomeViewContext.Provider>
      </CatalogueMain>
    </SiteCatalogue>
  );
}
