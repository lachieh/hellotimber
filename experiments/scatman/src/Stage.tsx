import * as stylex from "@stylexjs/stylex";
import { Nokia3310 } from "@heywood.dev/phone-3d";
import type { Nokia3310Key } from "@heywood.dev/phone-3d";
import { Framebuffer } from "@heywood.dev/phone-screen";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { CAST, cueAt, focusAt, FOV, framing, grooving } from "./cast";
import type { Performer } from "./cast";
import { paintComposer, paintCreature, paintFace } from "./lcd";
import { RIFF_NOTES } from "./score/riff";
import { at, BEAT_S, LEAD_IN_S } from "./score/score";
import type { Tracks } from "./tracks";

/** What the stage follows: the song's clock, and the performers' recorded motion once loaded. */
export interface Song {
  time(): number;
  tracks: Tracks | undefined;
}

const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The LCD's two colours, as phone-screen's renderer paints them (the phone keys its ink on them). */
const INK = [0x43, 0x52, 0x3d] as const;
const PAPER = [0xc7, 0xf0, 0xd8] as const;
/** An LCD repaints at most this often: the real panel is no faster. */
const LCD_FRAME_MS = 33;

/** One phone's screen: a framebuffer, and the canvas the 3D phone reads it from. */
class Lcd {
  readonly fb = new Framebuffer();
  readonly canvas = document.createElement("canvas");
  /** Counts the canvas's changes. */
  version = 0;
  readonly #ctx: CanvasRenderingContext2D;
  readonly #image: ImageData;
  readonly #shown: Uint8Array;

  constructor() {
    this.canvas.width = this.fb.width;
    this.canvas.height = this.fb.height;
    this.#ctx = this.canvas.getContext("2d")!;
    this.#image = this.#ctx.createImageData(this.fb.width, this.fb.height);
    this.#shown = new Uint8Array(this.fb.pixels.length).fill(2);
    this.flush();
  }

  /** Put the framebuffer on the canvas, if it changed. */
  flush(): void {
    const { pixels } = this.fb;
    if (pixels.every((p, i) => p === this.#shown[i])) return;
    this.#shown.set(pixels);
    const { data } = this.#image;
    for (let i = 0; i < pixels.length; i++) {
      const colour = pixels[i] === 1 ? INK : PAPER;
      data[i * 4] = colour[0];
      data[i * 4 + 1] = colour[1];
      data[i * 4 + 2] = colour[2];
      data[i * 4 + 3] = 255;
    }
    this.#ctx.putImageData(this.#image, 0, 0);
    this.version += 1;
  }
}

/** How loud a performer is at `t`, 0-1 against its own loudest. */
function level(id: string, song: Song, t: number): number {
  if (id === "phone") return cueAt(id, t) === undefined ? 0 : 1;
  return Math.sqrt(song.tracks?.unit(id, "level", t) ?? 0);
}

/** Whether a performer has sounded in the last second: its screen is lit while it has. */
function sounding(id: string, song: Song, t: number): boolean {
  if (id === "phone") {
    for (let back = 0; back <= 1; back += 0.1) if (cueAt(id, t - back) !== undefined) return true;
    return false;
  }
  return (song.tracks?.recentLevel(id, t, 1) ?? 0) > 0.02;
}

/** The lips a singer's protrusion counts as fully rounded at. */
const ROUNDED = 0.9;

function paint(lcd: Lcd, performer: Performer, song: Song, t: number): void {
  const { id, look } = performer;
  if (look.kind === "composer") {
    paintComposer(lcd.fb, cueAt(id, t)?.index);
  } else if (look.kind === "creature") {
    paintCreature(lcd.fb, look.creature, level(id, song, t) * 1.3);
  } else {
    const tracks = song.tracks;
    const voiced = (tracks?.recentLevel(id, t, 0.1) ?? 0) > 0.02;
    const widest = tracks?.max(id, "lipAp") ?? 1;
    const apart = Math.max(0, tracks?.value(id, "lipAp", t) ?? 0) / widest;
    paintFace(lcd.fb, {
      mouth: {
        open: voiced ? apart ** 0.8 : 0,
        round: voiced ? Math.min(1, (tracks?.value(id, "lipProt", t) ?? 0) / ROUNDED) : 0,
      },
      blink: (t + CAST.indexOf(performer) * 0.83) % 3.7 < 0.12,
      ...(look.captions ? { caption: cueAt(id, t)?.text ?? "" } : {}),
    });
  }
  lcd.flush();
}

/** The key each beatbox sound lands on, for the phones that play them. */
const SOUND_KEYS: Readonly<Record<string, Nokia3310Key>> = {
  B: "5",
  Pf: "2",
  t: "3",
  tss: "6",
  kch: "9",
  mmm: "0",
};

/** The keys a performer holds at `t`, as one string (to compare) of key names. */
function keysAt(performer: Performer, t: number): string {
  const cue = cueAt(performer.id, t);
  if (cue === undefined) return "";
  if (cue.index !== undefined) {
    const note = RIFF_NOTES[cue.index]!;
    return note.sharp ? `${note.key},#` : note.key;
  }
  if (performer.look.kind !== "face" || !performer.look.captions) return "";
  // A drum's key lifts as soon as it has sounded.
  return t - cue.t < 0.08 ? (SOUND_KEYS[cue.text] ?? "") : "";
}

const NO_KEYS: ReadonlySet<Nokia3310Key> = new Set();

function Phone({ performer, song }: { performer: Performer; song: Song }) {
  const lcd = useMemo(() => new Lcd(), []);
  const group = useRef<THREE.Group>(null);
  const [lit, setLit] = useState(false);
  const [keys, setKeys] = useState("");
  const pressed = useMemo(
    () => (keys === "" ? NO_KEYS : new Set(keys.split(",") as Nokia3310Key[])),
    [keys],
  );
  const state = useRef({ energy: 0, painted: 0 });
  const still = useMemo(reducedMotion, []);
  const index = CAST.indexOf(performer);
  const [x, y, z] = performer.position;

  useFrame((_, delta) => {
    const t = song.time();
    const s = state.current;
    const now = performance.now();
    if (now - s.painted >= LCD_FRAME_MS) {
      s.painted = now;
      paint(lcd, performer, song, t);
      setLit(sounding(performer.id, song, t));
      setKeys(keysAt(performer, t));
    }
    const g = group.current;
    if (g === null || still) return;
    s.energy += (level(performer.id, song, t) - s.energy) * Math.min(1, delta * 16);
    // Everyone lands on the beat while the band grooves; whoever sounds leans in.
    const beat = ((((t - LEAD_IN_S) / BEAT_S) % 1) + 1) % 1;
    const hop = grooving(t) ? 0.3 * (1 - beat) ** 2 : 0;
    const sway = Math.sin((Math.PI * (t - LEAD_IN_S)) / (2 * BEAT_S) + index * 1.3);
    // The last chord: the vibrating alert.
    const buzz = t >= at(32) && t < at(32) + 1 ? Math.sin(t * 190 + index) * 0.07 : 0;
    g.position.set(x + buzz, y + hop + 0.5 * s.energy, z + 1.2 * s.energy);
    g.rotation.set(
      -0.06 - 0.12 * s.energy,
      -Math.atan2(x, 70),
      0.04 * sway * (grooving(t) ? 1 : 0.3),
    );
    g.scale.setScalar(1 + 0.05 * s.energy);
  });

  return (
    <group ref={group} position={[x, y, z]} rotation={[-0.06, -Math.atan2(x, 70), 0]}>
      <Nokia3310
        screenCanvas={lcd.canvas}
        screenVersion={() => lcd.version}
        backlightOn={lit}
        bezelGlow={false}
        pressedKeys={pressed}
      />
    </group>
  );
}

/** Procedural studio reflections: without an environment the phones' chrome renders near black. */
function Environment() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const target = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = target.texture;
    scene.environmentIntensity = 0.35;
    return () => {
      scene.environment = null;
      target.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

/** A key light, and two coloured ones from the wings that flash with the kick. */
function Lights({ song }: { song: Song }) {
  const left = useRef<THREE.DirectionalLight>(null);
  const right = useRef<THREE.DirectionalLight>(null);
  useFrame(() => {
    const t = song.time();
    const kick = grooving(t) ? Math.sqrt(song.tracks?.unit("drums", "level", t) ?? 0) : 0;
    if (left.current !== null) left.current.intensity = 0.5 + 1.6 * kick;
    if (right.current !== null) right.current.intensity = 0.5 + 1.6 * kick;
  });
  return (
    <>
      <ambientLight intensity={0.22} />
      <directionalLight position={[10, 30, 40]} intensity={1.1} color="#fff6ea" />
      <directionalLight ref={left} position={[-40, 10, 10]} intensity={0.5} color="#8fe3a5" />
      <directionalLight ref={right} position={[40, 14, 4]} intensity={0.5} color="#f0b44c" />
      <hemisphereLight args={["#1c2026", "#3a3a44", 0.4]} />
    </>
  );
}

/** Cuts between the shot list's framings, drifting a little inside each. */
function Camera({ song }: { song: Song }) {
  const { camera, size } = useThree();
  const still = useMemo(reducedMotion, []);
  const target = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    const t = song.time();
    // Before the song starts, and for anyone who asked for less motion: the whole band.
    const shot = framing(still || t === 0 ? "band" : focusAt(t), size.width / size.height);
    const drift = still ? 0 : Math.sin(t * 0.45);
    target.set(...shot.target);
    camera.position.set(shot.position[0] + 1.5 * drift, shot.position[1], shot.position[2]);
    camera.lookAt(target);
  });
  return null;
}

const styles = stylex.create({ canvas: { position: "absolute", inset: 0 } });

/** The band on its stage: twelve phones, the lights and the camera, all following `song`. */
export function Stage({ song }: { song: Song }) {
  return (
    <Canvas
      {...stylex.props(styles.canvas)}
      dpr={[1, 2]}
      camera={{ fov: FOV, near: 1, far: 400, position: [0, 9, 80] }}
      gl={{ antialias: true, alpha: true }}
      resize={{ scroll: false, debounce: 0 }}
    >
      <Environment />
      <Lights song={song} />
      <Camera song={song} />
      <Suspense fallback={null}>
        {CAST.map((performer) => (
          <Phone key={performer.id} performer={performer} song={song} />
        ))}
      </Suspense>
    </Canvas>
  );
}
