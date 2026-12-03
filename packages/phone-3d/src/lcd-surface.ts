import type * as THREE from "three";

/**
 * The display plane's surface at `y`, and how far it leans: the model's plane isn't upright but
 * tilts back with the face (its top sits deeper than its bottom), so a flat layer put at its
 * front would float off it toward the top. A least-squares fit of z along y over its vertices.
 */
export function displaySurface(geometry: THREE.BufferGeometry): {
  zAt: (y: number) => number;
  /** Radians about x that turn a plane facing +z to lie on the surface. */
  tilt: number;
} {
  const position = geometry.getAttribute("position");
  let n = 0;
  let sy = 0;
  let sz = 0;
  let syy = 0;
  let syz = 0;
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i);
    const z = position.getZ(i);
    n++;
    sy += y;
    sz += z;
    syy += y * y;
    syz += y * z;
  }
  const spread = n * syy - sy * sy;
  const slope = n === 0 || spread === 0 ? 0 : (n * syz - sy * sz) / spread;
  const meanY = n === 0 ? 0 : sy / n;
  const meanZ = n === 0 ? 0 : sz / n;
  return { zAt: (y) => meanZ + slope * (y - meanY), tilt: Math.atan(slope) };
}
