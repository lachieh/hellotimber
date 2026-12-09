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
import { ABOUT } from "../../content/about";
import { CONTACT } from "../../content/contact";
import { EXPERIMENTS } from "../../content/experiments";
import { SNAKE } from "../../content/snake";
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
    "tambo",
    "Cosmonic",
    "Real Theory",
    "Open source",
    "herdr-plugin-cmux",
    "hellotimber",
  ]) {
    expect(page.getByText(title, { exact: true })).toBeDefined();
  }
  expect(page.getByRole("link", { name: "tambo-ai/tambo" }).getAttribute("href")).toBe(
    "https://github.com/tambo-ai/tambo",
  );
  expect(page.getByRole("link", { name: "lachieh/hellotimber" }).getAttribute("href")).toBe(
    "https://github.com/lachieh/hellotimber",
  );
});

it("puts the experiment links in the HTML without starting the phone", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={EXPERIMENTS} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("3 Experiments");
  for (const [title, slug] of [
    ["Nokia 3310 emulator", "nokia-emulator"],
    ["Hellotimber website, 2017", "hellotimber-website-2017"],
    ["Scatman for twelve Nokia 3310s", "scatman"],
    ["Scatman for eight voices", "scatman-chimera"],
  ]) {
    expect(page.getByRole("link", { name: `Open ${title}` }).getAttribute("href")).toBe(
      `/experiments/${slug}`,
    );
  }
});

it("offers Chat as an entry on the Contact page before hydration", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={CONTACT} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("4 Contact");
  expect(page.getByRole("link", { name: "Open Chat" }).getAttribute("href")).toBe("/contact/chat");
});

afterEach(() => vi.doUnmock("virtual:local-game-packages"));

it.each([true, false])(
  "lists and routes Doom only when its package exists (%s)",
  async (present) => {
    vi.resetModules();
    vi.doMock("virtual:local-game-packages", () => ({
      default: present ? ["/assets/doom.nokia-game-abc123.json"] : [],
    }));
    const [{ GAMES }, { routeTree }, { SITEMAP_PATHS }, { sectionOfRoute, routeOfPhonePath }] =
      await Promise.all([
        import("../../content/games"),
        import("../../routeTree.gen"),
        import("../../seo"),
        import("../phone/routes"),
      ]);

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
});
