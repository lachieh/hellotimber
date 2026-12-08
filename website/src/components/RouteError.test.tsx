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
import { afterEach, expect, it } from "vite-plus/test";
import { CatalogueMain } from "./Catalogue";
import { SiteCatalogue } from "./SiteCatalogue";
import { RouteError } from "./RouteError";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it.each([false, true])(
  "renders and retries a route error (inside layout: %s)",
  async (insideLayout) => {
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
    expect(alert.getByText("The loader failed")).toBeDefined();
    expect(alert.getByRole("heading", { level: 1 }).textContent).toBe("Something broke");
    expect(alert.getByRole("link", { name: "Back to the phone" }).getAttribute("href")).toBe("/");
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
