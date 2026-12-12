import { describe, expect, it } from "vite-plus/test";
import { COMPARISONS, goldenPixels } from "./manual-vs-golden";

describe("ManualVsGolden's screens", () => {
  it("compare a full hand-drawn frame with its golden, and none of them match", async () => {
    for (const comparison of COMPARISONS) {
      const golden = goldenPixels(await comparison.load(), comparison.golden);
      expect(comparison.manual).toHaveLength(84 * 48);
      expect(golden).toHaveLength(84 * 48);
      expect(golden).not.toEqual(comparison.manual);
    }
  });
});
