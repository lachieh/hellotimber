import { mountReact } from "@hellotimber/ui/mount";
import NokiaEmulator from "./NokiaEmulator";

export function mount(element: HTMLElement) {
  return mountReact(element, <NokiaEmulator />);
}
