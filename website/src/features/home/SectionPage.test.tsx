// @vitest-environment jsdom
import { within } from "@testing-library/dom";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vite-plus/test";
import { EXPERIMENTS } from "../../content/experiments";
import { SNAKE } from "../../content/snake";
import { SectionPage } from "./SectionPage";

it("puts the experiment links in the HTML without starting the phone", () => {
  const html = document.createElement("div");
  html.innerHTML = renderToStaticMarkup(<SectionPage section={EXPERIMENTS} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("4 Experiments");
  expect(page.getByRole("link", { name: "Open the emulator" }).getAttribute("href")).toBe(
    "/exp/nokia-emulator",
  );
  expect(page.getByRole("link", { name: "Open the 2017 website" }).getAttribute("href")).toBe(
    "/exp/hellotimber-website-2017",
  );
});

it("puts the controls beside a playable section, even before hydration", () => {
  const html = document.createElement("div");
  html.innerHTML = renderToStaticMarkup(<SectionPage section={SNAKE} />);
  const page = within(html);
  expect(page.getByRole("heading", { level: 1 }).textContent).toBe("7 Snake");
  const keys = within(page.getByLabelText("Keys"));
  expect(keys.getAllByRole("term").map((term) => term.textContent)).toContain("2 4 6 8");
  expect(keys.getAllByRole("definition").map((value) => value.textContent)).toContain(
    "Steer up, left, right, down",
  );
});
