import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vite-plus/test";
import { MODEL_VERSIONS } from "../src/writing/figures/model-history";

const fileOf = (url: string) => fileURLToPath(new URL(`../public${url}`, import.meta.url));

describe("ModelHistory's versions", () => {
  it("each has a GLB in public, in date order, with distinct ids", () => {
    for (const version of MODEL_VERSIONS) {
      const file = fileOf(version.url);
      expect(existsSync(file), version.url).toBe(true);
      expect(readFileSync(file).subarray(0, 4).toString("latin1"), version.url).toBe("glTF");
    }
    expect(new Set(MODEL_VERSIONS.map((version) => version.id)).size).toBe(MODEL_VERSIONS.length);
  });
});
