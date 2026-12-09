// The wide display, after the record's own video: a wall of overlapping silver panels
// (storyboard.ts says what each shows), each a window on one of CHIMERA's heads. The heads are still CHIMERA's
// line drawings, moved by what the engine did to sing; here they are printed in black on silver,
// as the video is.
//
// It is one canvas: every head is drawn by one WebGL renderer into a picture of its own (a face,
// a mouth, a head across the whole wall), and the panels are cut from those pictures.
//
// This module reaches CHIMERA's engine at import (its catalogue): load it only once
// `initChimera` has resolved.
import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { mouthWords } from "./chimera/ui/mouthWords.ts";
import { label, labelWidth } from "./chimera/ui/render/vector.ts";
import { instrument } from "@hellotimber/instrument-ui/tokens.stylex";
import { CAST, cueAt } from "./cast";
import { pointerOver } from "./pointer";
import { Singer } from "./singer";
import type { Song, Staging } from "./song";
import { cutAt, lookOf, singersIn, WALLS } from "./storyboard";
import type { Focus, Look, Panel, View } from "./storyboard";

/** The wall draws at most this many pixels across: it is a soft, grainy print, and every one
 *  of its pixels is painted several times a frame. */
const MAX_WIDTH_PX = 1920;
/** The wall's own picture, when it is a head much closer than the wall is high, is drawn at
 *  this much of the wall's resolution: it is background, behind the panels' own pictures. */
const LOOMING_DETAIL = 0.6;
/** The pictures of a frame are drawn in rows about this wide on the one WebGL canvas. */
const ATLAS_WIDTH_PX = 2600;
/** Frames come slower than this (ms) on a machine that cannot keep sixty a second: there the
 *  wall draws thirty, steadily, while the song plays. */
const SLOW_FRAME_MS = 21;
/** How much of a singer CHIMERA's camera takes in from top to bottom where it stands (cm). */
const CAMERA_SPAN_CM = 2 * 1.1 * 15.2;
/** The colour CHIMERA's own text is written in here. It writes by adding light: black adds only
 *  its opacity, which on a sheet of nothing is ink. */
const INK = "#000000";
/** CHIMERA's lines are drawn for a dark screen; as ink they want this much more weight. */
const INK_WEIGHT = 1.3;
/** In a picture of a mouth (or a brow, or a throat) it sits this far across, towards the side
 *  the head faces: the head is behind it. */
const PROFILE_ANCHOR = 0.6;
/** A window on the wall's own picture is this far out of true, at most (of the wall's width):
 *  the video's panels never quite line up. */
const WINDOW_SLIP = 0.011;

interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** A picture of a head to draw this frame: `view` with its focus at `anchor` in `box` (CSS px on
 *  the wall), for the panel `only`, or for every window. */
interface Picture {
  readonly key: string;
  readonly view: View;
  readonly box: Box;
  readonly anchor: { readonly x: number; readonly y: number };
  /** CSS px the camera's whole view is high. */
  readonly scale: number;
  readonly only: string | undefined;
}

/** The height a view's span is measured against in a frame: its own, or as much of it as a head
 *  can use before the frame is too narrow for it. */
const frameHeight = (width: number, height: number) => Math.min(height, 1.12 * width);

/** The pictures a shot needs on a wall `width` by `height`. */
function picturesOf(shot: Look, index: number, width: number, height: number): Picture[] {
  const pictures: Picture[] = [];
  shot.plate.forEach((placed, i) => {
    const scale = (frameHeight(width, height) * CAMERA_SPAN_CM) / placed.span;
    const [ax, ay] = [placed.x * width, placed.y * height];
    // The head and the words beside its mouth lie within three quarters of the camera's view.
    const [x0, y0] = [Math.max(0, ax - 0.8 * scale), Math.max(0, ay - 0.75 * scale)];
    const [x1, y1] = [Math.min(width, ax + 0.8 * scale), Math.min(height, ay + 0.75 * scale)];
    pictures.push({
      key: `${index}:plate${i}`,
      view: placed,
      box: { x: x0, y: y0, w: x1 - x0, h: y1 - y0 },
      anchor: { x: ax - x0, y: ay - y0 },
      scale,
      only: undefined,
    });
  });
  for (const panel of WALLS[shot.wall]) {
    const view = shot.insets[panel.id];
    if (view == null) continue;
    const box = {
      x: panel.x * width,
      y: panel.y * height,
      w: panel.w * width,
      h: panel.h * height,
    };
    const across =
      view.focus === "head" ? 0.5 : view.mirror === true ? 1 - PROFILE_ANCHOR : PROFILE_ANCHOR;
    pictures.push({
      key: `${index}:${panel.id}`,
      view,
      box,
      anchor: { x: box.w * across, y: box.h / 2 },
      scale: (frameHeight(box.w, box.h) * CAMERA_SPAN_CM) / view.span,
      only: panel.id,
    });
  }
  return pictures;
}

/** A number in -1..1 that is always the same for the same two whole numbers. */
function scatter(a: number, b: number): number {
  const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return 2 * (x - Math.floor(x)) - 1;
}

/** A tile of film grain. */
function grain(): HTMLCanvasElement {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 160;
  const ctx = tile.getContext("2d")!;
  const image = ctx.createImageData(tile.width, tile.height);
  for (let i = 0; i < image.data.length; i += 4) {
    const value = 255 * Math.random();
    image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
    image.data[i + 3] = 255;
  }
  ctx.putImageData(image, 0, 0);
  return tile;
}

/** One singer on the wall: its head, where the camera stands for it, and where the parts of it
 *  a view can centre on fall in that camera's view. */
class Subject {
  readonly singer: Singer;
  /** Each focus, in fractions of the camera's whole view. */
  readonly #focus: Readonly<Record<Focus, readonly [number, number]>>;
  readonly #lines: { resolution: THREE.Vector2 }[] = [];

  constructor(singer: Singer) {
    this.singer = singer;
    const { head, model } = singer;
    const camera = head.camera;
    camera.aspect = 1;
    camera.clearViewOffset();
    const { home, target } = head.poses(model);
    camera.position.copy(home);
    camera.lookAt(target);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const k = model.tract.scale;
    const lips = head
      .faceView(model, singer.shape, singer.artic)
      .handles(model, singer.shape, singer.artic)
      .find((handle) => handle.id === "lips")!.pos;
    const seen = (x: number, y: number, z: number): [number, number] => {
      const v = new THREE.Vector3(x, y, z).project(camera);
      return [(v.x + 1) / 2, (1 - v.y) / 2];
    };
    this.#focus = {
      head: seen(target.x, target.y, target.z),
      mouth: seen(lips.x, lips.y, 0),
      // Its eyes, and the brim of a hat if it wears one.
      brow: seen(lips.x - 0.9 * k, lips.y + 5.6 * k, 0),
      // From the vocal folds up to the back of the mouth.
      throat: seen(1.5 * k, 3.5 * k, 0),
    };
    head.scene.traverse((object) => {
      const material = (object as THREE.Mesh).material as
        | { resolution?: THREE.Vector2 }
        | undefined;
      if (material?.resolution !== undefined) this.#lines.push({ resolution: material.resolution });
    });
  }

  /**
   * Point the camera so that `focus` falls at (`ax`, `ay`) in a picture `width` by `height`
   * (CSS px), with its whole view `scale` high; CHIMERA's lines are drawn `weight` times their
   * own width.
   */
  frame(
    focus: Focus,
    ax: number,
    ay: number,
    width: number,
    height: number,
    scale: number,
    weight: number,
  ) {
    const [fx, fy] = this.#focus[focus];
    const camera = this.singer.head.camera;
    camera.setViewOffset(scale, scale, fx * scale - ax, fy * scale - ay, width, height);
    camera.updateProjectionMatrix();
    for (const line of this.#lines) line.resolution.set(width / weight, height / weight);
  }
}

/**
 * Whether to draw the wall plain: no soft focus, no grain, no smoothing of the lines' edges, and
 * coarser. Firefox gets it plain, as its canvas is the slow one; `?wall=plain` and `?wall=full`
 * in the address ask for either anywhere, to compare.
 */
function plainWall(): boolean {
  const asked = new URLSearchParams(window.location.search).get("wall");
  if (asked === "plain" || asked === "full") return asked === "plain";
  return /firefox/i.test(navigator.userAgent);
}
/** A plain wall draws at most this many pixels across. */
const PLAIN_WIDTH_PX = 1440;

const styles = stylex.create({
  // A 16:9 picture, as large as the frame it stands in lets it be.
  wall: {
    position: "absolute",
    top: "50%",
    left: "50%",
    width: "min(100cqw, 100cqh * 16 / 9)",
    height: "auto",
    aspectRatio: "16 / 9",
    transform: "translate(-50%, -50%)",
  },
  failed: {
    display: "grid",
    placeItems: "center",
    height: "100%",
    margin: 0,
    color: instrument.text2,
  },
});

/** The band on the wall. */
export default function Wall({ song, staging }: { song: Song; staging: Staging }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const asked = useRef(staging);
  asked.current = staging;
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas == null || ctx == null || song.tele === undefined) return;
    const glCanvas = document.createElement("canvas");
    let gl: THREE.WebGLRenderer;
    try {
      gl = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, alpha: true });
    } catch {
      setFailed(true);
      return;
    }
    // The palette's sRGB values go straight through, as CHIMERA's own view sets it.
    gl.outputColorSpace = THREE.LinearSRGBColorSpace;
    gl.setClearColor(0x000000, 0);
    // CHIMERA draws light on a dark screen; the wall wants that light as ink. A head is drawn
    // into `plate`, and from it onto the canvas as black, as opaque as the light was bright (as
    // if exposed to it twice: CHIMERA's dimmer lines would print too faint once). The 2D canvas
    // could do this with its blend modes, but not every browser does those on the graphics card.
    const plain = plainWall();
    const plate = new THREE.WebGLRenderTarget(1, 1, {
      samples: plain ? 0 : 4,
      depthBuffer: false,
    });
    const developer = new THREE.ShaderMaterial({
      uniforms: { light: { value: plate.texture }, part: { value: new THREE.Vector2(1, 1) } },
      vertexShader:
        "varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader:
        "uniform sampler2D light; uniform vec2 part; varying vec2 at;" +
        "void main() { float l = dot(texture2D(light, at * part).rgb, vec3(0.299, 0.587, 0.114));" +
        " gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - (1.0 - l) * (1.0 - l)); }",
      depthTest: false,
      depthWrite: false,
    });
    const tray = new THREE.Scene();
    tray.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), developer));
    const over = new THREE.Camera();
    gl.setPixelRatio(1);
    gl.setScissorTest(true);
    const tele = song.tele;
    const subjects = new Map(CAST.map((p) => [p.id, new Subject(new Singer(p, tele))]));
    const film = ctx.createPattern(grain(), "repeat");

    let width = 0;
    let height = 0;
    let dpr = 1;
    const fit = () => {
      [width, height] = [canvas.clientWidth, canvas.clientHeight];
      if (width === 0 || height === 0) return;
      dpr = Math.min(window.devicePixelRatio || 1, (plain ? PLAIN_WIDTH_PX : MAX_WIDTH_PX) / width);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);

    /** The pictures' own canvases, their halos, and the words at their mouths, by picture. */
    const sheets: {
      canvas: HTMLCanvasElement;
      ctx: CanvasRenderingContext2D;
      /** The sheet much smaller, to lay back over it as the soft edge a lens gives a line, and
       *  smaller still, as the haze it gives a dense part of the picture. */
      soft: HTMLCanvasElement;
      haze: HTMLCanvasElement;
    }[] = [];
    let words = new Map<string, ReturnType<typeof mouthWords>>();
    /** The cut on the wall and who is in it, and its look. */
    let showing = "";
    let shot: Look = lookOf(0, []);

    /** How many pixels `picture` is drawn at. */
    const sizeOf = (picture: Picture) => {
      const looming = picture.only === undefined && picture.scale > 1.2 * height;
      const density = dpr * (looming ? LOOMING_DETAIL : 1);
      return {
        density,
        w: Math.max(1, Math.round(picture.box.w * density)),
        h: Math.max(1, Math.round(picture.box.h * density)),
      };
    };

    /**
     * Draw `picture`'s head as ink at (`ox`, `oy`) on the WebGL canvas. Returns what finishes it
     * on sheet `slot` once every picture of the frame is there: the head taken off the canvas,
     * the word at its mouth, and the softness of a lens. (Every picture is drawn before any is
     * taken off: some browsers copy the whole WebGL canvas each time it has changed.)
     */
    const expose = (picture: Picture, slot: number, ox: number, oy: number) => {
      const subject = subjects.get(picture.view.id);
      if (subject === undefined) return undefined;
      const { head, model, shape, artic } = subject.singer;
      const sheet = (sheets[slot] ??= (() => {
        const made = document.createElement("canvas");
        return {
          canvas: made,
          ctx: made.getContext("2d")!,
          soft: document.createElement("canvas"),
          haze: document.createElement("canvas"),
        };
      })());
      const { box, anchor, view } = picture;
      const { density, w, h } = sizeOf(picture);
      const mirror = view.mirror === true;
      // A closer view is a bigger print: its lines are heavier.
      const weight = INK_WEIGHT * Math.min(2.4, Math.max(0.8, Math.sqrt(picture.scale / height)));
      subject.frame(
        view.focus,
        mirror ? box.w - anchor.x : anchor.x,
        anchor.y,
        box.w,
        box.h,
        picture.scale,
        weight,
      );
      if (plate.width < w || plate.height < h) {
        plate.setSize(Math.max(plate.width, w), Math.max(plate.height, h));
      }
      gl.setRenderTarget(plate);
      gl.setViewport(0, 0, w, h);
      gl.setScissor(0, 0, w, h);
      gl.render(head.scene, head.camera);
      gl.setRenderTarget(null);
      developer.uniforms.part!.value.set(w / plate.width, h / plate.height);
      gl.setViewport(ox, oy, w, h);
      gl.setScissor(ox, oy, w, h);
      gl.render(tray, over);
      // Where the camera sees the face now: the next picture of this head moves the camera.
      const seen = head.faceView(model, shape, artic);
      const handles = seen.handles(model, shape, artic);
      const places = new Map(
        handles.map((handle) => [handle.pos, [seen.X(handle.pos), seen.Y(handle.pos)]]),
      );
      const pxPerCm = seen.pxPerCm * box.w;
      return (dt: number) => {
        const c = sheet.ctx;
        if (sheet.canvas.width !== w || sheet.canvas.height !== h) {
          sheet.canvas.width = w;
          sheet.canvas.height = h;
        }
        c.globalCompositeOperation = "source-over";
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.clearRect(0, 0, w, h);
        c.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0);
        c.drawImage(glCanvas, ox, glCanvas.height - oy - h, w, h, 0, 0, w, h);
        c.setTransform(density, 0, 0, density, 0, 0);
        if (view.caption !== undefined) {
          const X = (p: { x: number; y: number }) => {
            const x = places.get(p)?.[0] ?? 0;
            return (mirror ? 1 - x : x) * box.w;
          };
          const Y = (p: { x: number; y: number }) => (places.get(p)?.[1] ?? 0) * box.h;
          const side = mirror ? -1 : 1;
          if (view.caption === "word") {
            let write = words.get(picture.key);
            if (write === undefined) {
              const id = view.id;
              const word = () => {
                const cue = cueAt(id, song.time());
                return cue === undefined ? null : { key: cue.t, text: cue.text };
              };
              write = mouthWords(word, INK, side);
              words.set(picture.key, write);
            }
            write(
              c,
              {
                handles: () => handles,
                X,
                Y,
                pxPerCm,
              },
              model,
              shape,
              artic,
              { w: box.w, h: box.h, dt },
            );
          } else {
            // The syllable across the picture, from the lips to its edge: it lands a little too
            // big and settles.
            const t = song.time();
            const cue = cueAt(view.id, t);
            const lips = handles.find((handle) => handle.id === "lips");
            if (cue !== undefined && lips !== undefined) {
              const text = cue.text.toUpperCase();
              const from = X(lips.pos) + side * 0.07 * box.h;
              const room = (side > 0 ? box.w - from : from) - 0.05 * box.w;
              const type = { weight: "m", ls: 0.04 } as const;
              const size = Math.min(
                0.5 * box.h,
                (0.5 * box.h * room) / labelWidth(c, text, { ...type, size: 0.5 * box.h }),
              );
              const landing = 1 + 0.16 * Math.max(0, 1 - (t - cue.t) / 0.07);
              label(c, text, from, Y(lips.pos) + 0.36 * size, {
                ...type,
                size: size * landing,
                color: INK,
                align: side > 0 ? "left" : "right",
              });
            }
          }
        }
        // The lens: the sheet laid back over itself out of focus, a little and a lot.
        c.setTransform(1, 0, 0, 1, 0, 0);
        c.imageSmoothingQuality = "high";
        for (const [small, down, alpha] of plain
          ? []
          : ([
              [sheet.soft, 3 * density, 0.5],
              [sheet.haze, 14 * density, 0.5],
            ] as const)) {
          const [sw, sh] = [Math.max(1, Math.round(w / down)), Math.max(1, Math.round(h / down))];
          if (small.width !== sw || small.height !== sh) {
            small.width = sw;
            small.height = sh;
          }
          const blur = small.getContext("2d")!;
          blur.clearRect(0, 0, sw, sh);
          blur.drawImage(sheet.canvas, 0, 0, sw, sh);
          c.globalAlpha = alpha;
          c.drawImage(small, 0, 0, w, h);
        }
        c.globalAlpha = 1;
        return sheet.canvas;
      };
    };

    /** A panel's silver, before any picture: lit from its middle, or (bare) across it. */
    const silver = (ctx: CanvasRenderingContext2D, box: Box, lit: boolean, turn: number) => {
      if (lit) {
        const [cx, cy] = [box.x + box.w / 2, box.y + 0.44 * box.h];
        const fill = ctx.createRadialGradient(cx, cy, 0, cx, cy, 0.62 * Math.hypot(box.w, box.h));
        fill.addColorStop(0, "#f1f1f1");
        fill.addColorStop(0.42, "#cbcbcb");
        fill.addColorStop(1, "#6f6f6f");
        ctx.fillStyle = fill;
      } else {
        const flip = turn > 0;
        const fill = ctx.createLinearGradient(
          flip ? box.x + box.w : box.x,
          box.y,
          flip ? box.x : box.x + box.w,
          box.y + box.h,
        );
        const shade = Math.round(18 * turn);
        const grey = (v: number) => `rgb(${v + shade} ${v + shade} ${v + shade})`;
        fill.addColorStop(0, grey(202));
        fill.addColorStop(0.55, grey(148));
        fill.addColorStop(1, grey(88));
        ctx.fillStyle = fill;
      }
      ctx.fillRect(box.x, box.y, box.w, box.h);
    };

    /** A panel's edge: it stands a little proud of the wall. */
    const bevel = (ctx: CanvasRenderingContext2D, box: Box, unit: number) => {
      const [mx, my] = [box.x + box.w / 2, box.y + box.h / 2];
      const reach = 0.5 * Math.hypot(box.w, box.h);
      const corner = ctx.createRadialGradient(mx, my, 0.55 * reach, mx, my, reach);
      corner.addColorStop(0, "rgba(0, 0, 0, 0)");
      corner.addColorStop(1, "rgba(0, 0, 0, 0.3)");
      ctx.fillStyle = corner;
      ctx.fillRect(box.x, box.y, box.w, box.h);
      const edge = Math.max(4, 0.045 * Math.min(box.w, box.h));
      const sides: [number, number, number, number][] = [
        [box.x, box.y, box.x + edge, box.y],
        [box.x + box.w, box.y, box.x + box.w - edge, box.y],
        [box.x, box.y, box.x, box.y + edge],
        [box.x, box.y + box.h, box.x, box.y + box.h - edge],
      ];
      for (const [x0, y0, x1, y1] of sides) {
        const shade = ctx.createLinearGradient(x0, y0, x1, y1);
        shade.addColorStop(0, "rgba(0, 0, 0, 0.3)");
        shade.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = shade;
        ctx.fillRect(box.x, box.y, box.w, box.h);
      }
      const inset = 2.5 * unit;
      ctx.lineWidth = 1.2 * unit;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
      ctx.beginPath();
      ctx.moveTo(box.x + inset, box.y + box.h - inset);
      ctx.lineTo(box.x + inset, box.y + inset);
      ctx.lineTo(box.x + box.w - inset, box.y + inset);
      ctx.stroke();
      ctx.strokeStyle = "rgba(0, 0, 0, 0.28)";
      ctx.beginPath();
      ctx.moveTo(box.x + box.w - inset, box.y + inset);
      ctx.lineTo(box.x + box.w - inset, box.y + box.h - inset);
      ctx.lineTo(box.x + inset, box.y + box.h - inset);
      ctx.stroke();
      ctx.lineWidth = 2.2 * unit;
      ctx.strokeStyle = "#0a0a0a";
      ctx.strokeRect(box.x, box.y, box.w, box.h);
    };

    /** A panel as it stands until the next cut: its silver and the shadow it casts (`base`, a
     *  margin wider than the panel all round), and its edge, which lies over its picture. They
     *  are painted once a shot: gradients and soft shadows are slow to paint every frame. */
    interface Tile {
      readonly box: Box;
      readonly margin: number;
      readonly base: HTMLCanvasElement;
      readonly edge: HTMLCanvasElement;
      /** How far its window on the wall's picture is out of true. */
      readonly slip: readonly [number, number];
      readonly window: boolean;
    }
    let tiles: Tile[] = [];
    let tiled = "";
    let lens: HTMLCanvasElement | undefined;
    const sheetOf = (w: number, h: number) => {
      const made = document.createElement("canvas");
      made.width = Math.max(1, Math.round(w * dpr));
      made.height = Math.max(1, Math.round(h * dpr));
      const c = made.getContext("2d")!;
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      return [made, c] as const;
    };
    const tile = (shot: Look, index: number, pictures: readonly Picture[]) => {
      const unit = height / 720;
      const margin = 24 * unit;
      tiles = WALLS[shot.wall].map((panel: Panel, at) => {
        const box = {
          x: panel.x * width,
          y: panel.y * height,
          w: panel.w * width,
          h: panel.h * height,
        };
        const inset = shot.insets[panel.id];
        const window = inset === undefined && shot.plate.length > 0;
        const slip: [number, number] = window
          ? [
              scatter(at, index) * WINDOW_SLIP * width,
              scatter(at + 40, index) * WINDOW_SLIP * width,
            ]
          : [0, 0];
        const [base, b] = sheetOf(box.w + 2 * margin, box.h + 2 * margin);
        b.translate(margin - box.x, margin - box.y);
        if (at > 0) {
          // It casts a shadow on the panels under it.
          b.save();
          b.shadowColor = "rgba(0, 0, 0, 0.6)";
          b.shadowBlur = 14 * unit * dpr;
          b.shadowOffsetX = 2 * unit * dpr;
          b.shadowOffsetY = 4 * unit * dpr;
          b.fillStyle = "#555";
          b.fillRect(box.x, box.y, box.w, box.h);
          b.restore();
        }
        b.beginPath();
        b.rect(box.x, box.y, box.w, box.h);
        b.clip();
        if (window) {
          // A window on the wall's own picture: the studio's grey, and a light behind each head.
          b.fillStyle = "#7c7c7c";
          b.fillRect(box.x, box.y, box.w, box.h);
          for (const picture of pictures) {
            if (picture.only !== undefined) continue;
            const [cx, cy] = [
              picture.box.x + picture.anchor.x + slip[0],
              picture.box.y + picture.anchor.y + slip[1],
            ];
            const reach = Math.min(0.95 * picture.scale, 0.8 * height);
            const halo = b.createRadialGradient(cx, cy, 0, cx, cy, reach);
            halo.addColorStop(0, "rgba(244, 244, 244, 1)");
            halo.addColorStop(0.4, "rgba(226, 226, 226, 0.88)");
            halo.addColorStop(1, "rgba(190, 190, 190, 0)");
            b.fillStyle = halo;
            b.fillRect(box.x, box.y, box.w, box.h);
          }
        } else {
          silver(b, box, inset != null, scatter(at, 7));
        }
        const [edge, e] = sheetOf(box.w, box.h);
        e.translate(-box.x, -box.y);
        bevel(e, box, unit);
        return { box, margin, base, edge, slip, window };
      });
      // The lens darkens towards its corners.
      const [made, l] = sheetOf(width, height);
      const reach = Math.max(width, height);
      const dark = l.createRadialGradient(
        width / 2,
        height / 2,
        0.35 * reach,
        width / 2,
        height / 2,
        0.62 * reach,
      );
      dark.addColorStop(0, "rgba(0, 0, 0, 0)");
      dark.addColorStop(1, "rgba(0, 0, 0, 0.32)");
      l.fillStyle = dark;
      l.fillRect(0, 0, width, height);
      lens = made;
    };

    let frame = 0;
    let last = performance.now();
    let heard = 0;
    let pace = 16;
    let slow = false;
    let odd = false;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (width === 0 || height === 0) return;
      // A machine that cannot keep sixty frames a second gets thirty even ones, not an uneven
      // forty: once it has shown itself slow, the wall draws every other frame while the song
      // plays.
      if (song.playing()) {
        if (!slow) {
          pace += 0.05 * (Math.min(100, now - last) - pace);
          slow = pace > SLOW_FRAME_MS;
        }
        odd = !odd;
        if (slow && odd) return;
      }
      const t = song.time();
      // The words at the mouths keep the song's time, so they fly at its pace however the frames
      // come, and hold still when it does.
      const moved = t - heard;
      heard = t;
      const wait = Math.min(0.05, (now - last) / 1000);
      last = now;
      const dt = moved > 0 && moved < 0.25 ? moved : song.playing() ? wait : 0;
      const { layout, on } = asked.current;
      const index = cutAt(t, layout);
      const cut = `${index} ${on.join(" ")}`;
      if (cut !== showing) {
        showing = cut;
        shot = lookOf(index, on);
        words = new Map();
      }
      // The heads turn a little towards the pointer.
      const pointer = pointerOver(canvas);
      for (const id of singersIn(shot)) {
        const singer = subjects.get(id)?.singer;
        singer?.turnTo(pointer);
        singer?.stand();
        singer?.update(t, now);
      }
      const pictures = picturesOf(shot, index, width, height);
      // The pictures share the WebGL canvas, in rows.
      let [ox, oy, row, across] = [0, 0, 0, 0];
      const spots = pictures.map((picture) => {
        const { w, h } = sizeOf(picture);
        if (ox > 0 && ox + w > ATLAS_WIDTH_PX) [ox, oy, row] = [0, oy + row, 0];
        const spot = [ox, oy] as const;
        [ox, row, across] = [ox + w, Math.max(row, h), Math.max(across, ox + w)];
        return spot;
      });
      if (glCanvas.width < across || glCanvas.height < oy + row) {
        gl.setSize(Math.max(glCanvas.width, across), Math.max(glCanvas.height, oy + row), false);
      }
      gl.setScissorTest(false);
      gl.clear();
      gl.setScissorTest(true);
      const exposed = pictures.map((picture, slot) => expose(picture, slot, ...spots[slot]!));
      const drawn = exposed.map((finish) => finish?.(dt));

      const key = `${cut} ${width} ${height} ${dpr}`;
      if (key !== tiled) {
        tiled = key;
        tile(shot, index, pictures);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#0a0a0a";
      ctx.fillRect(0, 0, width, height);
      WALLS[shot.wall].forEach((panel: Panel, at) => {
        const { box, margin, base, edge, slip, window } = tiles[at]!;
        ctx.drawImage(base, box.x - margin, box.y - margin, box.w + 2 * margin, box.h + 2 * margin);
        const printed = window
          ? pictures.flatMap((picture, slot) => {
              const sheet = drawn[slot];
              if (picture.only !== undefined || sheet === undefined) return [];
              const { x, y, w, h } = picture.box;
              return [[sheet, x + slip[0], y + slip[1], w, h] as const];
            })
          : pictures.flatMap((picture, slot) => {
              const sheet = drawn[slot];
              if (picture.only !== panel.id || sheet === undefined) return [];
              return [[sheet, box.x, box.y, box.w, box.h] as const];
            });
        if (printed.length > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(box.x, box.y, box.w, box.h);
          ctx.clip();
          for (const [sheet, x, y, w, h] of printed) ctx.drawImage(sheet, x, y, w, h);
          ctx.restore();
        }
        ctx.drawImage(edge, box.x, box.y, box.w, box.h);
      });
      // The film: grain, and the lens.
      if (film !== null && !plain) {
        ctx.save();
        ctx.globalAlpha = 0.045;
        ctx.translate(-Math.random() * 160, -Math.random() * 160);
        ctx.fillStyle = film;
        ctx.fillRect(0, 0, width + 160, height + 160);
        ctx.restore();
      }
      if (lens !== undefined) ctx.drawImage(lens, 0, 0, width, height);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const subject of subjects.values()) subject.singer.dispose();
      plate.dispose();
      developer.dispose();
      gl.dispose();
      // Browsers allow few live WebGL contexts: give this one back now.
      gl.forceContextLoss();
    };
  }, [song]);

  if (failed) return <p {...stylex.props(styles.failed)}>The wall needs WebGL.</p>;
  return (
    <canvas
      ref={canvasRef}
      {...stylex.props(styles.wall)}
      data-wall=""
      role="img"
      aria-label="The band on a wall of overlapping panels: faces, mouths and throats, cut on the bar"
    />
  );
}
