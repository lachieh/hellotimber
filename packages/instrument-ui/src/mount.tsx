import { createRoot } from "react-dom/client";
import type { ReactNode } from "react";

export function mountReact(element: HTMLElement, children: ReactNode) {
  const root = createRoot(element);
  root.render(children);
  return () => root.unmount();
}
