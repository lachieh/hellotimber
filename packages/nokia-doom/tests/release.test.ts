import { encodeBase64 } from "@hellotimber/nokia-games-sdk";
import { expect, it } from "vite-plus/test";
import { packageText } from "../scripts/build.ts";
import { packageProblem, releaseTag } from "../scripts/release.ts";
import { DOOM_MANIFEST } from "../src/index.ts";

/** The smallest Wasm module: the package checks hold for the manifest, not the module. */
const MODULE = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);

it("names the release by the hash of this checkout's inputs", () => {
  expect(releaseTag()).toMatch(/^nokia-doom-[0-9a-f]{16}$/);
  expect(releaseTag()).toBe(releaseTag());
});

it("takes a downloaded package only with this checkout's manifest", async () => {
  expect(await packageProblem(packageText(DOOM_MANIFEST, MODULE, encodeBase64))).toBeUndefined();
  const renamed = { ...DOOM_MANIFEST, name: "DOOM II" };
  expect(await packageProblem(packageText(renamed, MODULE, encodeBase64))).toBe(
    "its manifest is not this checkout's",
  );
  expect(await packageProblem("<html>Not Found</html>")).toMatch(/game package/);
});
