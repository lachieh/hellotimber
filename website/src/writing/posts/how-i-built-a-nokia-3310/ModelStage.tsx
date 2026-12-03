import * as stylex from "@stylexjs/stylex";
// The 3D half of ModelHistory, in its own chunk: three.js and the models load only for it.
import { grained, settleRest, tiltBetween, tiltRotation, watchTilt } from "@hellotimber/phone-3d";
import { useGLTF } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { MODEL_VERSIONS, type ModelVersion } from "./model-history";

const styles = stylex.create({ canvas: { width: "100%", height: "100%" } });

const DRACO = "/draco/";
/** How tall the phone stands in the scene, as the stage frames it. */
const PHONE_HEIGHT = 10;

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The stage's studio: its environment for reflections, its three lights. */
function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.4;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return (
    <>
      <ambientLight intensity={0.3} />
      <directionalLight position={[4, 6, 8]} intensity={1.0} />
      <directionalLight position={[-5, -2, 4]} intensity={0.3} />
    </>
  );
}

/** One version's model, stood up to the stage's height and centred. */
function Model({ version }: { version: ModelVersion }) {
  const { scene } = useGLTF(version.url, DRACO);
  // Each version is its own scene: a copy, so switching back never finds one another left moved.
  const model = useMemo(() => {
    const copy = scene.clone(true);
    // What glTF can't carry, the export left in the materials' extras and it goes back on here:
    // the LCD's layers drawn as they are (not tone mapped), and the cover's grain (a shader hook).
    copy.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const material = object.material as THREE.Material;
      if (material.userData.toneMapped === false) material.toneMapped = false;
      const grain = material.userData.grain as [number, number, number] | undefined;
      if (grain === undefined || !(material instanceof THREE.MeshStandardMaterial)) return;
      const [density, amount, sheen] = grain;
      object.material = grained(material.clone(), { density, amount, sheen });
    });
    return copy;
  }, [scene]);
  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const centre = box.getCenter(new THREE.Vector3());
    return { scale: PHONE_HEIGHT / size.y, centre };
  }, [model]);
  return (
    <group scale={fit.scale}>
      <primitive object={model} position={fit.centre.clone().negate()} />
    </group>
  );
}

/** How far the phone leans towards the pointer at the canvas edge, in radians. */
const POINTER_LEAN = { x: 0.18, y: 0.35 };

/**
 * Leans the phone a little towards the pointer and, on a handset, against its tilt (as if held
 * still in the world while the handset moves around it). Neither under reduced motion.
 */
function Lean({ children }: { children: ReactNode }) {
  const canvas = useThree((state) => state.gl.domElement);
  const group = useRef<THREE.Group>(null);
  const quiet = useMemo(still, []);
  const pointer = useRef({ x: 0, y: 0 });
  // The latest sensor reading and the rest pose it is measured from; unset without a sensor.
  const tilt = useRef<{ now: THREE.Quaternion; rest: THREE.Quaternion }>(undefined);
  useEffect(() => {
    if (quiet) return;
    const onMove = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      const { left, top, width, height } = canvas.getBoundingClientRect();
      pointer.current = {
        x: ((event.clientX - left) / width) * 2 - 1,
        y: ((event.clientY - top) / height) * 2 - 1,
      };
    };
    const onLeave = (event: PointerEvent) => {
      if (event.pointerType === "mouse") pointer.current = { x: 0, y: 0 };
    };
    canvas.addEventListener("pointermove", onMove, { passive: true });
    canvas.addEventListener("pointerleave", onLeave);
    const stopTilt = watchTilt((now) => {
      tilt.current = { now, rest: tilt.current?.rest ?? now };
    });
    return () => {
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      stopTilt();
    };
  }, [canvas, quiet]);
  useFrame((_, dt) => {
    const g = group.current;
    if (g === null) return;
    const sensed = tilt.current;
    if (sensed !== undefined) sensed.rest = settleRest(sensed.rest, sensed.now, dt);
    const turn =
      sensed === undefined ? { x: 0, y: 0 } : tiltRotation(tiltBetween(sensed.rest, sensed.now));
    const x = pointer.current.y * POINTER_LEAN.x + turn.x;
    const y = pointer.current.x * POINTER_LEAN.y + turn.y;
    g.rotation.x += (x - g.rotation.x) * 0.06;
    g.rotation.y += (y - g.rotation.y) * 0.06;
  });
  return <group ref={group}>{children}</group>;
}

/** Loads a version without showing it, and says when it's ready to swap in. */
function Fetch({ version, onReady }: { version: ModelVersion; onReady: () => void }) {
  useGLTF(version.url, DRACO);
  useEffect(onReady, [onReady]);
  return null;
}

export default function ModelStage({
  version,
  onReady,
}: {
  version: ModelVersion;
  /** The chosen version is on the stage. */
  onReady: (id: string) => void;
}) {
  // What's on the stage: the last version that loaded, until the chosen one has.
  const [shown, setShown] = useState<ModelVersion | null>(null);

  // The rest load behind the first, so switching is a swap rather than a wait.
  const started = shown !== null;
  useEffect(() => {
    if (!started) return;
    for (const each of MODEL_VERSIONS) useGLTF.preload(each.url, DRACO);
  }, [started]);

  useEffect(() => {
    if (shown !== null) onReady(shown.id);
  }, [shown, onReady]);

  return (
    <div {...stylex.props(styles.canvas)}>
      <Canvas dpr={[1, 2]} camera={{ position: [0, 0, 15], fov: 42 }}>
        {shown !== null && (
          // Keyed: each version is a scene of its own (studio, turntable, model), not the last
          // one's parts changed.
          <group key={shown.id}>
            <Studio />
            <Lean>
              <Model version={shown} />
            </Lean>
          </group>
        )}
        {shown?.id !== version.id && (
          <Suspense fallback={null}>
            <Fetch key={version.id} version={version} onReady={() => setShown(version)} />
          </Suspense>
        )}
      </Canvas>
    </div>
  );
}
