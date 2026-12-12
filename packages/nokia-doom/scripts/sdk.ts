// The game SDK for a Node script. Its sources import each other without extensions, which Node
// does not resolve alone (tests get this from Vite).
import { registerHooks } from "node:module";
import type * as Sdk from "@heywood.dev/nokia-games-sdk";

export type { Sdk };

let hooked = false;

export async function loadSdk(): Promise<typeof Sdk> {
  if (!hooked) {
    hooked = true;
    registerHooks({
      resolve(specifier, context, nextResolve) {
        try {
          return nextResolve(specifier, context);
        } catch (error) {
          if (!specifier.startsWith(".")) throw error;
          return nextResolve(`${specifier}.ts`, context);
        }
      },
    });
  }
  return (await import("@heywood.dev/nokia-games-sdk")) as typeof Sdk;
}
