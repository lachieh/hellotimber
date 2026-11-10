// The band as CHIMERA draws a voice: its own 3D head renderer (./chimera, carried from the
// project), one head per singer, each replaying the telemetry the engine recorded while it sang.
//
// This module reaches CHIMERA's engine at import (its catalogue): load it only once
// `initChimera` has resolved.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { VoiceModel } from "./chimera/ui/analysis.ts";
import { V } from "./chimera/ui/colors.ts";
import { mouthWords } from "./chimera/ui/mouthWords.ts";
import type { ViewFlags } from "./chimera/ui/render/anatomy.ts";
import { Anatomy3D } from "./chimera/ui/render/anatomy3d.ts";
import { Beams, Poly } from "./chimera/ui/render/beams3d.ts";
import { Glow } from "./chimera/ui/render/vector.ts";
import { bopping, CAST, cueAt, layout, shownAt } from "./cast";
import type { Performer } from "./cast";
import { BEAT_S, LEAD_IN_S } from "./score";
import type { Song } from "./song";
import { TeleTrack } from "./tele";

/** The heads as CHIMERA's duet page shows them: the airway lit by its pressure, the breath as
 *  particles, no measurements. */
const VIEW: ViewFlags = { pressure: true, particles: true, grid: false, calipers: false };

const BODY_MIX = {
  male: { female: 0, child: 0 },
  female: { female: 1, child: 0 },
  child: { female: 0, child: 1 },
} as const;

/** Most pixels per CSS pixel a head draws at: eight heads are eight WebGL canvases. */
const MAX_DPR = 1.5;
/** The song moving back, or on by more than this between two frames (s), is a jump: a head drops
 *  its motion's history. */
const JUMP_S = 0.25;
/** A pane narrower than this for its height is filled from side to side by its head; there the
 *  lead's camera stands this much further back, to keep its hat in the picture. */
const NARROW_PANE = 0.8;
const HAT_ROOM = 1.14;
/** With more heads than this on the display, each draws every other frame. */
const FULL_RATE_HEADS = 4;

/**
 * What makes the lead Scatman John: a fedora and a moustache, drawn in the head's own beams and
 * in its own coordinates (template cm: x forward, y up, z across), so they turn and nod with it.
 */
class Costume {
  readonly #beams = new Beams();
  readonly #line = new Poly();
  readonly #scale: number;
  readonly #head: THREE.Object3D;

  /** `head` is the group the renderer moves the head by. */
  constructor(scene: THREE.Scene, head: THREE.Object3D, scale: number) {
    this.#head = head;
    this.#scale = scale;
    scene.add(this.#beams.group);
  }

  resize(width: number, height: number): void {
    this.#beams.setResolution(width, height);
  }

  /** A ring round the head at height `y`: `rx` front to back about `cx`, `rz` across. `lift`
   *  curls its sides up and dips its front, as a brim does. */
  #ring(cx: number, y: number, rx: number, rz: number, colour: string, width: number, lift = 0) {
    const k = this.#scale;
    const line = this.#line.reset();
    for (let i = 0; i < 48; i++) {
      const angle = (i / 48) * Math.PI * 2;
      const dip = lift * (Math.sin(angle) ** 2 - 0.8 * Math.max(0, Math.cos(angle)) ** 2);
      line.p((cx + rx * Math.cos(angle)) * k, (y + dip) * k, rz * Math.sin(angle) * k);
    }
    this.#beams.poly(line, colour, width, { close: true, alpha: 0.9 });
  }

  draw(): void {
    const k = this.#scale;
    const beams = this.#beams;
    beams.group.position.copy(this.#head.position);
    beams.group.quaternion.copy(this.#head.quaternion);
    beams.group.scale.copy(this.#head.scale);
    beams.begin();
    // The fedora, pulled down to the brow: a brim, a crown of four rings pinched along its
    // top, and a band.
    const crown = [
      [-0.1, 17.8, 8.6, 8.0],
      [-0.2, 19.6, 8.4, 7.8],
      [-0.3, 21.7, 7.9, 7.2],
      [-0.5, 23.7, 6.9, 5.9],
    ] as const;
    this.#ring(0.2, 17.6, 12.2, 11.0, V.white, 1.3, 0.7);
    this.#ring(0.2, 17.5, 11.9, 10.7, V.white, 0.85, 0.7);
    for (const [cx, y, rx, rz] of crown) this.#ring(cx, y, rx, rz, V.white, 1.05);
    for (const y of [18.4, 19.1]) this.#ring(-0.15, y, 8.6, 8.0, V.amber, 1.3);
    for (let i = 0; i < 8; i++) {
      const angle = ((i + 0.5) / 8) * Math.PI * 2;
      const line = this.#line.reset();
      for (const [cx, y, rx, rz] of crown) {
        line.p((cx + rx * Math.cos(angle)) * k, y * k, rz * Math.sin(angle) * k);
      }
      beams.poly(line, V.white, 0.85, { alpha: 0.5 });
    }
    for (const z of [-2.4, 0, 2.4]) {
      const depth = z === 0 ? 1.3 : 0.5;
      const line = this.#line.reset();
      for (let i = 0; i <= 12; i++) {
        const u = i / 12;
        line.p((-7.2 + 13.4 * u) * k, (23.7 - depth * Math.sin(Math.PI * u)) * k, z * k);
      }
      beams.poly(line, V.white, 0.85, { alpha: 0.8 });
    }
    // The moustache: from under the nose out past the corners of the mouth, and up.
    const half = [
      [7.6, 10.15, 0],
      [7.5, 10.0, 0.9],
      [7.25, 9.75, 1.9],
      [6.85, 9.6, 2.7],
      [6.45, 9.85, 3.3],
      [6.3, 10.25, 3.5],
    ] as const;
    for (const side of [-1, 1]) {
      for (const dy of [-0.2, 0, 0.2]) {
        const line = this.#line.reset();
        for (const [x, y, z] of half) line.p(x * k, (y + dy * (1 - z / 4)) * k, side * z * k);
        beams.poly(line, V.white, 1.6, { hot: true });
      }
    }
    beams.end();
  }

  dispose(): void {
    this.#beams.group.removeFromParent();
    this.#beams.dispose();
  }
}

/** One singer's head in its pane. `facing` is the side of the display it looks towards. */
function Head({
  performer,
  song,
  facing,
  stride,
}: {
  performer: Performer;
  song: Song;
  facing: 1 | -1;
  /** Draw every `stride`th frame. */
  stride: number;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const facingRef = useRef(facing);
  facingRef.current = facing;
  const strideRef = useRef(stride);
  strideRef.current = stride;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (wrap == null || canvas == null || ctx == null || song.tele === undefined) return;
    const glCanvas = document.createElement("canvas");
    let gl: THREE.WebGLRenderer;
    try {
      gl = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: false });
    } catch {
      setFailed(true);
      return;
    }
    // The palette's sRGB values go straight through, as CHIMERA's own view sets it.
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    gl.setClearColor(0x000000, 1);
    const model = new VoiceModel(BODY_MIX[performer.body], 48000);
    const track = new TeleTrack(song.tele, performer.id, performer.body);
    const head = new Anatomy3D();
    head.centred = true;
    const glow = new Glow();
    const costume =
      performer.id === "lead"
        ? new Costume(head.scene, head.scene.children[0]!, model.tract.scale)
        : undefined;
    const word = () => {
      const cue = cueAt(performer.id, song.time());
      return cue === undefined ? null : { key: cue.t, text: cue.text };
    };

    let width = 0;
    let height = 0;
    let dpr = 1;
    let looking: 1 | -1 | 0 = 0;
    let words = mouthWords(word, V.green, 1);
    /** Stand the camera at the head's three-quarter view, on the side it faces. */
    const pose = () => {
      looking = facingRef.current;
      head.facing = looking;
      words = mouthWords(word, V.green, looking);
      const { home, target } = head.poses(model);
      // The renderer frames a head, and the fedora's brim is wider than one: in a pane the head
      // fills from side to side, the lead stands a little further off.
      const back = costume !== undefined && width / height < NARROW_PANE ? HAT_ROOM : 1;
      head.camera.position.copy(home).sub(target).multiplyScalar(back).add(target);
      head.camera.lookAt(target);
    };
    const fit = () => {
      const box = wrap.getBoundingClientRect();
      [width, height] = [box.width, box.height];
      if (width === 0 || height === 0) return;
      dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      gl.setPixelRatio(dpr);
      gl.setSize(width, height, false);
      head.resize(width, height);
      costume?.resize(width, height);
      pose();
    };
    const observer = new ResizeObserver(fit);
    observer.observe(wrap);

    let frame = 0;
    let count = 0;
    let last = performance.now();
    let heard = -1;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      // A hidden pane has no size; a crowded display draws each head on alternate frames.
      if (width === 0 || height === 0 || ++count % strideRef.current !== 0) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      const wall = Math.min(0.5, (now - last) / 1000);
      last = now;
      if (looking !== facingRef.current) pose();
      const t = song.time();
      const moved = heard < 0 ? 0 : t - heard;
      heard = t;
      const jumped = moved < 0 || moved > JUMP_S;
      if (jumped) head.resetMotion();
      // The face keeps the song's time while the song moves (so its nods fall on the beat however
      // the frames come), and the wall's while it stands still.
      const elapsed = moved > 0 && !jumped ? moved : wall;
      // A head bops on the beat only when that is polite (cast.ts `bopping`): CHIMERA's face nods
      // as the sixteenth it is told moves on, harder into each bar. Paused, a head holds the
      // moment it was paused in, word and lit airway and all (CHIMERA's own pages bring it to
      // rest instead).
      const sixteenth = Math.floor(((t - LEAD_IN_S) / BEAT_S) * 4);
      const tele = track.message(t, bopping(t) ? sixteenth % 16 : -1);
      const artic = VoiceModel.articFromArray(tele.t.artic);
      head.face.update(tele, elapsed);
      const shape = model.frame(artic);
      head.update(model, shape, artic, tele, VIEW, dt);
      costume?.draw();
      gl.render(head.scene, head.camera);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(glCanvas, 0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      words(ctx, head.faceView(model, shape, artic), model, shape, artic, {
        w: width,
        h: height,
        dt,
      });
      glow.apply(canvas, ctx, dpr);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      costume?.dispose();
      head.dispose();
      model.dispose();
      gl.dispose();
      // Browsers allow few live WebGL contexts: give this one back now.
      gl.forceContextLoss();
    };
  }, [performer, song]);

  return (
    <div ref={wrapRef} className="chim-head__view">
      {failed ? (
        <p className="chim-head__failed">This head needs WebGL.</p>
      ) : (
        <canvas ref={canvasRef} role="img" aria-label={`${performer.name}, ${performer.plays}`} />
      )}
    </div>
  );
}

/** The band on the display: the heads of whoever the shot list shows, laid out to fill it. */
export default function Heads({ song }: { song: Song }) {
  const stage = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(() => shownAt(song.time()).join(" "));
  const [aspect, setAspect] = useState(16 / 9);

  useEffect(() => {
    const el = stage.current;
    if (el === null) return;
    const observer = new ResizeObserver(() => {
      if (el.clientHeight > 0) setAspect(el.clientWidth / el.clientHeight);
    });
    observer.observe(el);
    // The shot list is in bars: looking a few times a beat is in time.
    const tick = setInterval(() => setShown(shownAt(song.time()).join(" ")), 40);
    return () => {
      observer.disconnect();
      clearInterval(tick);
    };
  }, [song]);

  const cells = new Map(layout(shown.split(" "), aspect).map((cell) => [cell.id, cell]));
  const stride = cells.size > FULL_RATE_HEADS ? 2 : 1;
  return (
    <div ref={stage} className="chim-heads">
      {CAST.map((performer) => {
        const cell = cells.get(performer.id);
        const style =
          cell === undefined
            ? { display: "none" }
            : {
                left: `${cell.x * 100}%`,
                top: `${cell.y * 100}%`,
                width: `${cell.width * 100}%`,
                height: `${cell.height * 100}%`,
              };
        // A head looks into the display: those right of its middle face left.
        const facing = cell !== undefined && cell.x + cell.width / 2 > 0.51 ? -1 : 1;
        return (
          <div key={performer.id} className="chim-head" style={style} data-head={performer.id}>
            <Head performer={performer} song={song} facing={facing} stride={stride} />
            <p className="chim-head__label">
              <span>{performer.name}</span> <span>{performer.plays}</span>
            </p>
          </div>
        );
      })}
    </div>
  );
}
