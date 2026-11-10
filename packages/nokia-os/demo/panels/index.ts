// Every demo panel, one line each (demo/main.ts mounts them in plan order): a plan adds its demo
// controls as `demo/panels/<slug>.ts` exporting a `DemoPanel` and one `export` line here.
// Nothing else may be exported here.
export { callsPanel } from "./calls";
export { chatAndContentPanel } from "./chat-and-content";
export { clockPanel } from "./clock";
export { gamesPanel } from "./games";
export { goldensPanel } from "./goldens";
export { lightsPanel } from "./lights";
export { messagesPanel } from "./messages";
export { phoneBookPanel } from "./phone-book";
export { phonePanel } from "./phone";
export { profilesPanel } from "./profiles";
export { simPanel } from "./sim";
export { soundPanel } from "./sound";
export { storagePanel } from "./storage";
export { t9Panel } from "./t9";
