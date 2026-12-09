import { mountReact } from "@hellotimber/instrument-ui/mount";
import Scatman from "./Scatman";

export function mount(element: HTMLElement) {
  return mountReact(element, <Scatman />);
}
