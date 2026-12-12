import { mountReact } from "@hellotimber/ui/mount";
import Scatman from "./Scatman";

export function mount(element: HTMLElement) {
  return mountReact(element, <Scatman />);
}
