import { mountReact } from "@heywood.dev/ui/mount";
import type { ExperimentRouter } from "@heywood.dev/experiments";
import { Website2017 } from "./Website2017";

export function mount(element: HTMLElement, router: ExperimentRouter<"/" | "/canvas">) {
  return mountReact(element, <Website2017 router={router} />);
}
