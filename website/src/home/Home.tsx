// The homepage's parts around the phone (plan 32 D8, D9, D11, D12), set as a Braun-style product
// catalogue (website/DESIGN.md): the running head, the index, the exhibit's caption, the spread,
// the section pages and the key guides.
import { HANDSET } from "@hellotimber/phone-3d/sketch";
import { Link } from "@tanstack/react-router";
import { useContext, useRef } from "react";
import type { KeyboardEvent, MouseEvent } from "react";
import type { PageBlock, Section, Spec } from "../content/section";
import { SECTIONS } from "../content/sections";
import { site } from "../content/site";
import { REPOSITORIES } from "../content/links";
import { updateSettings, useSettings } from "../settings";
import type { HomeView } from "./view";
import { HomeViewContext } from "./view-context";

/** The section's number on the phone's menu, as its LCD shows it in the top right corner. */
const menuNumber = (section: Section) => SECTIONS.indexOf(section) + 1;

/** The handset's size and weight, as a spec sheet gives them. */
const HANDSET_SIZE = `${HANDSET.heightMm} × ${HANDSET.widthMm} × ${HANDSET.depthMm} mm, ${HANDSET.weightG} g`;

/** The running head across the top of every page; on narrow screens it carries the contents. */
export function RunningHead() {
  return (
    <header className="cat-head">
      <Link to="/" className="cat-head__name">
        {site.name}
      </Link>
      <p className="cat-head__line">{site.jobTitle}, Atlanta</p>
      <MenuDisclosure />
    </header>
  );
}

/** The sections, the current route's marked: entering a section moves the mark, not highlighting
 *  it on the phone. */
function SectionLinks({ onSelect }: { onSelect?: (event: MouseEvent<HTMLAnchorElement>) => void }) {
  return (
    <ol>
      {SECTIONS.map((section) => (
        <li key={section.id}>
          <Link to={section.route} activeProps={{ "aria-current": "page" }} onClick={onSelect}>
            <span className="cat-num">{menuNumber(section)}</span>
            {section.label}
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** The contents as a native disclosure in the running head, shown on narrow screens only. */
function MenuDisclosure() {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  function close() {
    if (!disclosure.current?.open) return;
    summary.current?.focus();
    disclosure.current.open = false;
  }

  function handleKey(event: KeyboardEvent<HTMLDetailsElement>) {
    // These keys belong to the disclosure while focus is inside it.
    if (event.key === "Enter" || event.key === "Escape") event.stopPropagation();
    if (event.type === "keydown" && event.key === "Escape" && event.currentTarget.open) {
      event.preventDefault();
      close();
    }
  }

  function select(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      close();
    }
  }

  return (
    <nav className="cat-head__menu" aria-label="Contents">
      <details
        ref={disclosure}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false;
        }}
        onKeyDownCapture={handleKey}
        onKeyUpCapture={handleKey}
      >
        <summary ref={summary} className="cat-label">
          Contents
        </summary>
        <SectionLinks onSelect={select} />
      </details>
    </nav>
  );
}

/** The index beside the phone on wide screens. */
export function Contents() {
  return (
    <nav className="cat-index" aria-label="Contents">
      <h2 className="cat-label">Contents</h2>
      <SectionLinks />
    </nav>
  );
}

/** Sound and where things come from. */
export function Colophon() {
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

/** The caption under the phone: the figure on the index pages, what it shows beside a page. */
export function ExhibitCaption({ view }: { view: HomeView | undefined }) {
  if (view?.kind === "docked") {
    return (
      <p className="cat-caption">
        The phone at {view.section.label}. <kbd>C</kbd> goes back to the menu.
      </p>
    );
  }
  return (
    <p className="cat-caption">
      <span className="cat-caption__fig">Fig. 1</span> Nokia 3310, front. {HANDSET_SIZE}. Shown at
      about actual size.
    </p>
  );
}

function SpecSheet({ specs, label }: { specs: readonly Spec[]; label: string }) {
  return (
    <dl className="cat-specs" aria-label={label}>
      {specs.map((spec) => (
        <div key={spec.label}>
          <dt>{spec.label}</dt>
          <dd>{spec.value}</dd>
        </div>
      ))}
    </dl>
  );
}

const INTRO_SPECS: readonly Spec[] = [
  { label: "Model", value: "Nokia 3310" },
  { label: "Display", value: "84 × 48 pixels" },
  { label: "Start", value: "Menu: Enter, or the middle key" },
];

function Heading({ section }: { section: Section }) {
  return (
    <h1 className="cat-display">
      <span className="cat-display__num">{menuNumber(section)}</span> {section.label}
    </h1>
  );
}

/** `/`: the spread for the item the phone has highlighted, or the introduction. */
export function Spread() {
  const view = useContext(HomeViewContext);
  const section: Section | undefined = view?.kind === "spread" ? view.section : undefined;
  if (section === undefined) {
    return (
      <article className="cat-spread" key="intro">
        <h1 className="cat-display">{site.name}</h1>
        <p className="cat-standfirst">{site.tagline}</p>
        <SpecSheet specs={INTRO_SPECS} label="The phone" />
      </article>
    );
  }
  return (
    <article className="cat-spread" key={section.id} data-section={section.id}>
      <Heading section={section} />
      <p className="cat-standfirst">{section.summary}</p>
      <SpecSheet specs={section.specs} label={section.label} />
      <div className="cat-more">
        <Link to={section.route}>
          {section.label} <span aria-hidden="true">→</span>
        </Link>
      </div>
    </article>
  );
}

function Block({ block }: { block: PageBlock }) {
  switch (block.kind) {
    case "text":
      return <p>{block.text}</p>;
    case "list":
      return (
        <ul className="cat-list">
          {block.items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      );
    case "links":
      return (
        <dl className="cat-specs">
          {block.links.map((link) => (
            <div key={link.href}>
              <dt>{link.name}</dt>
              <dd>
                <a href={link.href} rel={link.rel}>
                  {link.label}
                </a>
              </dd>
            </div>
          ))}
        </dl>
      );
    case "entries":
      return (
        <ul className="cat-entries">
          {block.entries.map((entry) => (
            <li key={entry.title}>
              <h2>{entry.title}</h2>
              <p className="cat-entries__when">
                {entry.datetime === undefined ? (
                  entry.when
                ) : (
                  <time dateTime={entry.datetime}>{entry.when}</time>
                )}
              </p>
              <p className="cat-entries__body">
                {entry.body}
                {entry.link !== undefined && (
                  <>
                    {" "}
                    <a href={entry.link.href} rel={entry.link.rel}>
                      {entry.link.label}
                    </a>
                  </>
                )}
              </p>
            </li>
          ))}
        </ul>
      );
  }
}

export function SectionPage({ section }: { section: Section }) {
  return (
    <article className="cat-page">
      <Heading section={section} />
      <p className="cat-standfirst">{section.summary}</p>
      <div className="cat-page__body">
        {section.kind === "page" ? (
          section.page.map((block, i) => <Block key={i} block={block} />)
        ) : (
          <>
            <dl className="cat-specs cat-keys" aria-label="Keys">
              {section.guide.map((key) => (
                <div key={key.label}>
                  <dt>
                    <kbd>{key.label}</kbd>
                  </dt>
                  <dd>{key.value}</dd>
                </div>
              ))}
            </dl>
            <SpecSheet specs={section.specs} label={`${section.label} details`} />
          </>
        )}
      </div>
    </article>
  );
}
