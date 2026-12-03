import type { ReactNode } from "react";
import { Masthead } from "../components/Catalogue";
import { REPOSITORIES } from "../content/links";
import { updateSettings, useSettings } from "../settings";
import { Contents, ContentsMenu } from "./Contents";
import { PhoneExhibit } from "./PhoneExhibit";
import type { HomeView } from "./view";
import { HomeViewContext } from "./view-context";
import "../components/catalogue.css";
import "./home.css";

function Colophon() {
  const { muted } = useSettings();
  return (
    <footer className="cat-colophon">
      <button
        type="button"
        role="switch"
        aria-checked={!muted}
        className="cat-switch"
        onClick={() => updateSettings({ muted: !muted })}
      >
        <span className="cat-switch__lamp" aria-hidden="true" />
        Sound
        <span className="cat-switch__state" aria-hidden="true">
          {muted ? "Off" : "On"}
        </span>
      </button>
      <ul>
        <li>
          <a href={REPOSITORIES.source.href}>Source</a>
        </li>
      </ul>
    </footer>
  );
}

export function Home({ view, children }: { view: HomeView | undefined; children: ReactNode }) {
  return (
    <div className="cat cat-home" data-view={view?.kind ?? "spread"}>
      <Masthead>
        <ContentsMenu />
      </Masthead>
      <Contents />
      <PhoneExhibit view={view} />
      <main className="cat-main">
        <HomeViewContext.Provider value={view}>{children}</HomeViewContext.Provider>
      </main>
      <Colophon />
    </div>
  );
}
