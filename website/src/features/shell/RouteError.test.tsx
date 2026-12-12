// @vitest-environment jsdom
import { within } from "@testing-library/dom";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, expect, it, vi } from "vite-plus/test";
import { CatalogueMain } from "./Catalogue";
import { SiteCatalogue } from "./SiteCatalogue";
import { RouteError } from "./RouteError";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllEnvs();
});

it.each([
  { insideLayout: false, dev: true },
  { insideLayout: true, dev: true },
  { insideLayout: true, dev: false },
])(
  "renders and retries a route error (inside layout: $insideLayout, dev: $dev)",
  async ({ insideLayout, dev }) => {
    vi.stubEnv("DEV", dev);
    let failing = true;
    const rootRoute = createRootRoute({ component: insideLayout ? CatalogueLayout : Outlet });
    const pageRoute = createRoute({
      getParentRoute: () => rootRoute,
      path: "/",
      loader: () => {
        if (failing) throw new Error("The loader failed");
        return null;
      },
      component: () => <p>The page</p>,
    });
    const router = createRouter({
      routeTree: rootRoute.addChildren([pageRoute]),
      history: createMemoryHistory({ initialEntries: ["/"] }),
      defaultErrorComponent: RouteError,
    });
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
    await act(async () => {
      await router.load();
      root.render(<RouterProvider router={router} />);
    });

    const page = within(host);
    expect(page.getByRole("banner")).toBeDefined();
    expect(page.getAllByRole("navigation", { name: "Contents" })).toHaveLength(2);
    expect(page.getByRole("contentinfo")).toBeDefined();
    const alert = within(within(page.getByRole("main")).getByRole("alert"));
    if (dev) {
      const detail = alert.getByText("The loader failed");
      expect(detail.closest("[hidden]")).toBe(detail);
      const toggle = alert.getByRole("button", { name: "see the error" });
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      expect(toggle.getAttribute("aria-controls")).toBe(detail.id);
      act(() => toggle.click());
      expect(toggle.getAttribute("aria-expanded")).toBe("true");
      expect(detail.closest("[hidden]")).toBeNull();
      act(() => toggle.click());
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
      expect(detail.closest("[hidden]")).toBe(detail);
    } else {
      expect(alert.getByText("This page hit an error and couldn't finish.")).toBeDefined();
      expect(alert.queryByRole("button", { name: "see the error" })).toBeNull();
      expect(alert.queryByText("The loader failed")).toBeNull();
    }
    expect(alert.getByRole("heading", { level: 1 }).textContent).toBe("Something broke");
    expect(alert.getByRole("link", { name: "Back" }).getAttribute("href")).toBe("/");
    expect(page.queryByText("The page")).toBeNull();

    failing = false;
    await act(async () => {
      alert.getByRole("button", { name: "Try again" }).click();
      await new Promise((resolve) => setTimeout(resolve, 50));
    });
    expect(page.getByText("The page")).toBeTruthy();
    expect(page.queryByRole("alert")).toBeNull();
  },
);

function CatalogueLayout() {
  return (
    <SiteCatalogue>
      <CatalogueMain>
        <Outlet />
      </CatalogueMain>
    </SiteCatalogue>
  );
}
