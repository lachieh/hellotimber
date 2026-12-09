import { mountReact } from "@hellotimber/instrument-ui/mount";
import ScatmanChimera from "./ScatmanChimera";

export function mount(element: HTMLElement) {
  return mountReact(element, <ScatmanChimera />);
}
