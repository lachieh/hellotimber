/** Injected by vite define — short build hash for the *#06# IMEI gag. */
declare const __BUILD_HASH__: string;

/** True only when the site's development server is serving the app. */
declare const __SITE_DEVTOOLS__: boolean;

/** The StyleX dev runtime: refetches the generated CSS when a component's styles change. */
declare module "virtual:stylex:runtime";

/** The game packages built in this checkout (`localGamePackages`), as URLs. */
declare module "virtual:local-game-packages" {
  export const keyboards: Readonly<
    Record<string, import("@hellotimber/phone-core").KeyboardMap | undefined>
  >;
  const urls: readonly string[];
  export default urls;
}
