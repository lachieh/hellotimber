import { mountReact } from "@hellotimber/instrument-ui/mount";
import NokiaEmulator from "./NokiaEmulator";

export function mount(element: HTMLElement) {
  return mountReact(element, <NokiaEmulator />);
}
