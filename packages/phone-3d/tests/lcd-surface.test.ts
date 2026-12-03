import * as THREE from "three";
import { describe, expect, it } from "vite-plus/test";
import { displaySurface } from "../src/lcd-surface";

/** A plane `h` tall leaning back by `lean` radians, its middle at (0, y0, z0), as the GLB's is. */
function leaningPlane(lean: number, y0: number, z0: number, h = 0.06): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(0.08, h, 4, 6);
  plane.rotateX(lean);
  plane.translate(0, y0, z0);
  return plane;
}

describe("displaySurface", () => {
  it("finds a leaning plane's depth along its height and its lean", () => {
    // The model's plane: about 3.3 mm deeper at its top than its bottom over 6 cm of face.
    const lean = -Math.atan(0.0033 / 0.0596);
    const surface = displaySurface(leaningPlane(lean, 0.165, 0.0245));
    expect(surface.tilt).toBeCloseTo(lean, 6);
    expect(surface.zAt(0.165)).toBeCloseTo(0.0245, 6);
    // A flat layer at the plane's front would float this far off it at the top; on the surface it doesn't.
    const top = 0.165 + 0.03 * Math.cos(lean);
    expect(surface.zAt(top)).toBeCloseTo(0.0245 + 0.03 * Math.sin(lean), 6);
  });

  it("is flat for an upright plane", () => {
    const surface = displaySurface(leaningPlane(0, 0.1, 0.02));
    expect(surface.tilt).toBeCloseTo(0, 9);
    expect(surface.zAt(0.5)).toBeCloseTo(0.02, 9);
  });
});
