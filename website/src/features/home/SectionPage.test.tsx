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
import { expect, it } from "vite-plus/test";
import { ABOUT } from "../../content/about";
import { CONTACT } from "../../content/contact";
import { EXPERIMENTS } from "../../content/experiments";
import { GAMES } from "../../content/games";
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
  expect(page.getByRole("link", { name: "Open the emulator" }).getAttribute("href")).toBe(
    "/exp/nokia-emulator",
  );
  expect(page.getByRole("link", { name: "Open the 2017 website" }).getAttribute("href")).toBe(
    "/exp/hellotimber-website-2017",
  );
});

it("offers Chat as an entry on the Contact page before hydration", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={CONTACT} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("4 Contact");
  expect(page.getByRole("link", { name: "Open Chat" }).getAttribute("href")).toBe("/contact/chat");
});

it("links to Snake and 2048 from Games before hydration", async () => {
  const html = document.createElement("div");
  html.innerHTML = await serverHtml(<SectionPage section={GAMES} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("5 Games");
  const links = page.getAllByRole("link");
  expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
    ["Snake", "/games/snake"],
    ["2048", "/games/2048"],
  ]);
});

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
