// @vitest-environment jsdom
import { within } from "@testing-library/dom";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { GAME_2048 } from "../games/2048";
import { ABOUT } from "../about/content";
import { CHAT } from "../contact/chat/content";
import { CONTACT } from "../contact/content";
import { EXPERIMENTS } from "../experiments/content";
import { WRITING } from "../writing/content";
import { SNAKE } from "../games/snake";
import { SectionPage } from "./SectionPage";

/** The server's HTML for `node`: its links to the site's pages need a router to resolve. */
async function serverHtml(node: ReactNode): Promise<string> {
  const router = createRouter({
    routeTree: createRootRoute({ component: () => node }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  return renderToStaticMarkup(<RouterProvider router={router} />);
}

it("renders the bio, career and projects together on About", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={ABOUT} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("1 About");
  expect(page.getByText(/Hi, I'm Lachlan/)).toBeDefined();
  for (const title of [
    "Tambo",
    "Cosmonic",
    "RealTheory",
    "Open Source",
    "herdr-plugin-cmux",
    "hellotimber",
  ]) {
    expect(page.getByText(title, { exact: true })).toBeDefined();
  }
  expect(page.queryByRole("link", { name: "Freelance" })).toBeNull();
  const work = within(page.getByLabelText("Work"));
  expect(work.getAllByRole("term").map((term) => term.textContent)).toEqual([
    "Tambo",
    "Cosmonic",
    "RealTheory",
    "DigitalCrafts",
    "Morrison",
    "Freelance",
  ]);
  expect(work.getByText("2025–now")).toBeDefined();
  const projects = within(page.getByLabelText("Projects"));
  expect(projects.getAllByRole("term").map((term) => term.textContent)).toEqual([
    "hellotimber",
    "Bubsie",
    "Railway provider",
    "Mise for Raycast",
    "fontsecret",
    "skills",
    "Webhook Delivery Builder",
    "herdr-plugin-cmux",
    "Open Source",
  ]);
  expect(projects.getByText("A shared baby log: feeds, sleep and diapers in a tap")).toBeDefined();
  expect(projects.queryByText("2026")).toBeNull();
  expect(projects.getByText(/^Algolia, Meta, .*wasmCloud$/)).toBeDefined();
  expect(page.getByRole("link", { name: "Tambo" }).getAttribute("href")).toBe("https://tambo.co");
  expect(page.getByRole("link", { name: "Webhook Delivery Builder" }).getAttribute("href")).toBe(
    "https://github.com/lachieh/ha-webhook-delivery-builder",
  );
  expect(page.getByRole("link", { name: "hellotimber" }).getAttribute("href")).toBe(
    "https://github.com/lachieh/hellotimber",
  );
});

it("puts the experiment links in the HTML without starting the phone", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={EXPERIMENTS} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("3 Experiments");
  const entries = page.getAllByRole("listitem");
  expect(entries).toHaveLength(4);
  for (const [title, slug, datetime, label] of [
    ["Nokia 3310 emulator", "nokia-emulator", "2026-11-03", "3 Nov 2026"],
    ["Hellotimber website, 2017", "hellotimber-website-2017", "2017-07-09", "9 Jul 2017"],
    ["Scatman for twelve Nokia 3310s", "scatman", "2026-11-10", "10 Nov 2026"],
    ["Scatman for eight voices", "scatman-chimera", "2026-11-10", "10 Nov 2026"],
  ]) {
    const heading = page.getByRole("heading", { level: 2, name: title });
    const link = within(heading).getByRole("link", { name: title });
    expect(link.getAttribute("href")).toBe(`/experiments/${slug}`);
    const card = within(entries.find((entry) => entry.contains(heading))!);
    expect(card.getAllByRole("link")).toEqual([link]);
    const [time] = card.getAllByRole("time");
    expect(card.getAllByRole("time")).toHaveLength(1);
    expect(time?.getAttribute("datetime")).toBe(datetime);
    expect(time?.textContent).toBe(label);
  }
});

it("links each Writing title and shows its publication date", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={WRITING} />);
  const entries = within(html).getAllByRole("listitem");
  expect(entries).toHaveLength(WRITING.page[0].entries.length);
  for (const [index, entry] of WRITING.page[0].entries.entries()) {
    const card = within(entries[index]!);
    const heading = card.getByRole("heading", { level: 2, name: entry.title });
    const link = within(heading).getByRole("link", { name: entry.title });
    expect(card.getAllByRole("link")).toEqual([link]);
    expect(link.getAttribute("href")).toBe(`/writing/${entry.link.page.params.slug}`);
    expect(card.getByRole("time").getAttribute("datetime")).toBe(entry.datetime);
  }
});

it("links the Contact page's Txt row to Chat before hydration", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={CONTACT} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("4 Contact");
  expect(page.getByRole("link", { name: "Nokia 3310" }).getAttribute("href")).toBe("/contact/chat");
});

afterEach(() => vi.doUnmock("virtual:local-game-packages"));

it.each([true, false])(
  "lists and routes Doom only when its package exists (%s)",
  async (present) => {
    vi.resetModules();
    vi.doMock("virtual:local-game-packages", () => ({
      keyboards: { doom: { key: { Control: "5", " ": "0", Tab: "*" } } },
      default: present ? ["/assets/doom.nokia-game-abc123.json"] : [],
    }));
    const [{ GAMES }, { routeTree }, { SITEMAP_PATHS }, { sectionOfRoute, routeOfPhonePath }] =
      await Promise.all([
        import("../games/content"),
        import("../../routeTree.gen"),
        import("../seo/sitemap-paths"),
        import("../phone/routes"),
      ]);

    if (present) {
      const { DOOM } = await import("../games/doom");
      expect(DOOM).toBeDefined();
      if (DOOM === undefined) throw new Error("Missing Doom section");
      const game = document.createElement("div");
      game.innerHTML = await serverHtml(<SectionPage section={DOOM} />);
      const keys = within(within(game).getByLabelText("Keys"));
      for (const label of ["Ctrl", "Space", "Tab"]) expect(keys.getByText(label)).toBeDefined();
    }

    const html = document.createElement("div");
    html.innerHTML = await serverHtml(<SectionPage section={GAMES} />);
    const page = within(html);
    expect(page.getByRole("heading", { level: 1 }).textContent).toBe("5 Games");
    expect(page.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "/games/snake",
      "/games/2048",
      ...(present ? ["/games/doom"] : []),
    ]);
    expect(SITEMAP_PATHS.includes("/games/doom")).toBe(present);
    expect(sectionOfRoute("/games/doom")).toBe(present ? "doom" : undefined);
    expect(routeOfPhonePath("menu/games/doom")).toBe(present ? "/games/doom" : "/games");

    const router = createRouter({
      routeTree,
      history: createMemoryHistory({ initialEntries: ["/games/doom"] }),
    });
    await router.load();
    html.innerHTML = renderToStaticMarkup(<RouterProvider router={router} />);
    expect(page.getByRole("heading", { name: present ? "DOOM" : "Not found" })).toBeDefined();
  },
  15000,
);

it("puts the controls beside a playable section, even before hydration", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={SNAKE} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("Snake");
  const keys = within(page.getByLabelText("Keys"));
  expect(keys.getAllByRole("term").map((term) => term.textContent)).toContain("2 4 6 8");
  expect(keys.getAllByRole("definition").map((value) => value.textContent)).toContain(
    "Steer up, left, right, down",
  );
  expect(keys.getByText("↑ / Numpad 8")).toBeDefined();
});

it("shows 2048's movement bindings from the packaged manifest", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={GAME_2048} />);
  const keys = within(within(html).getByLabelText("Keys"));
  expect(keys.getByText("↓ / Numpad 2")).toBeDefined();
});

it("shows Chat as a note and one contact list, without the key guide", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={CHAT} />);
  const page = within(html);
  expect(page.getByText("txt me! or maybe ur 2 boring?")).toBeTruthy();
  expect(page.getByText(/anyone can send me a message/)).toBeTruthy();
  expect(page.getByText(/come back later in the same browser/)).toBeTruthy();
  expect(page.queryByRole("list", { name: "Keys" })).toBeNull();
  expect(page.queryByText("Middle key (Enter), then type with 0-9")).toBeNull();
  expect(page.getAllByRole("term").map((term) => term.textContent)).toEqual([
    "Lachlan",
    "Recruiter Rachel",
    "Y2K Support",
  ]);
  expect(page.getByText("0491 570 006")).toBeTruthy();
});
