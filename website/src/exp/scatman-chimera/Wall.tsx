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
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { V } from "./chimera/ui/colors.ts";
import { mouthWords } from "./chimera/ui/mouthWords.ts";
import { Glow, label, labelWidth } from "./chimera/ui/render/vector.ts";
import { CAST, cueAt } from "./cast";
import { pointerOver } from "./pointer";
import { Singer } from "./singer";
import type { Song } from "./song";
import { panelsOf, placeOf, shotAt, singersIn } from "./storyboard";
import type { Focus, Panel, Shot, View } from "./storyboard";

/** The wall draws at most this many pixels across: it is a soft, grainy print, and every one
 *  of its pixels is painted several times a frame. */
const MAX_WIDTH_PX = 1920;
/** The wall's own picture, when it is a head much closer than the wall is high, is drawn at
 *  this much of the wall's resolution: it is background, behind the panels' own pictures. */
const LOOMING_DETAIL = 0.6;
/** Frames come slower than this (ms) on a machine that cannot keep sixty a second: there the
 *  wall draws thirty, steadily, while the song plays. */
const SLOW_FRAME_MS = 21;
/** How much of a singer CHIMERA's camera takes in from top to bottom where it stands (cm). */
const CAMERA_SPAN_CM = 2 * 1.1 * 15.2;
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
function picturesOf(shot: Shot, index: number, width: number, height: number): Picture[] {
  const pictures: Picture[] = [];
  const tall = height > width;
  shot.plate.forEach((placed, i) => {
    const scale = (frameHeight(width, height) * CAMERA_SPAN_CM) / placed.span;
    const place = placeOf(placed, tall);
    const [ax, ay] = [place.x * width, place.y * height];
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
  for (const panel of panelsOf(shot.wall, tall)) {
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

/** The band on the wall. */
export default function Wall({ song }: { song: Song }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas == null || ctx == null || song.tele === undefined) return;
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
      dpr = Math.min(window.devicePixelRatio || 1, MAX_WIDTH_PX / width);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(canvas);

    /** The pictures' own canvases, their halos, and the words at their mouths, by picture. */
    const sheets: {
      canvas: HTMLCanvasElement;
      ctx: CanvasRenderingContext2D;
      glow: Glow;
      haze: Glow;
    }[] = [];
    let words = new Map<string, ReturnType<typeof mouthWords>>();
    let showing = -1;

    /** Draw `picture` on sheet `slot`, as CHIMERA draws it, light on dark: its head, the word at
     *  its mouth, its glow. (The wall prints it as ink when it lays it on a panel.) */
    const draw = (picture: Picture, slot: number, dt: number) => {
      const subject = subjects.get(picture.view.id);
      if (subject === undefined) return undefined;
      const { head, model, shape, artic } = subject.singer;
      const sheet = (sheets[slot] ??= (() => {
        const made = document.createElement("canvas");
        // CHIMERA's glow, and a much wider one: printed, it is the soft dark a lens gives a
        // dense part of the picture.
        return {
          canvas: made,
          ctx: made.getContext("2d")!,
          glow: new Glow(),
          haze: new Glow(15, 0.6, 8),
        };
      })());
      const { box, anchor, view } = picture;
      const looming = picture.only === undefined && picture.scale > 1.2 * height;
      const density = dpr * (looming ? LOOMING_DETAIL : 1);
      const [w, h] = [
        Math.max(1, Math.round(box.w * density)),
        Math.max(1, Math.round(box.h * density)),
      ];
      if (sheet.canvas.width !== w || sheet.canvas.height !== h) {
        sheet.canvas.width = w;
        sheet.canvas.height = h;
      }
      if (glCanvas.width < w || glCanvas.height < h) {
        gl.setSize(Math.max(glCanvas.width, w), Math.max(glCanvas.height, h), false);
      }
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
      gl.setViewport(0, 0, w, h);
      gl.setScissor(0, 0, w, h);
      gl.render(head.scene, head.camera);
      const c = sheet.ctx;
      c.globalCompositeOperation = "source-over";
      c.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? w : 0, 0);
      c.drawImage(glCanvas, 0, glCanvas.height - h, w, h, 0, 0, w, h);
      c.setTransform(density, 0, 0, density, 0, 0);
      if (view.caption !== undefined) {
        const seen = head.faceView(model, shape, artic);
        const X = (p: { x: number; y: number }) => (mirror ? 1 - seen.X(p) : seen.X(p)) * box.w;
        const Y = (p: { x: number; y: number }) => seen.Y(p) * box.h;
        const side = mirror ? -1 : 1;
        if (view.caption === "word") {
          let write = words.get(picture.key);
          if (write === undefined) {
            const id = view.id;
            const word = () => {
              const cue = cueAt(id, song.time());
              return cue === undefined ? null : { key: cue.t, text: cue.text };
            };
            write = mouthWords(word, V.green, side);
            words.set(picture.key, write);
          }
          write(
            c,
            {
              handles: (m, f, a) => seen.handles(m, f, a),
              X,
              Y,
              pxPerCm: seen.pxPerCm * box.w,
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
          const lips = seen.handles(model, shape, artic).find((handle) => handle.id === "lips");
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
              color: V.white,
              align: side > 0 ? "left" : "right",
            });
          }
        }
      }
      sheet.glow.apply(sheet.canvas, c, density);
      sheet.haze.apply(sheet.canvas, c, density);
      return sheet.canvas;
    };

    /** Print `sheet` on the wall at `x`, `y`, `w` by `h` (inside the clip): its light is ink,
     *  dark where it was bright. The wall is turned to a negative, exposed to the sheet twice
     *  (CHIMERA's dimmer lines would print too faint once) and turned back; the colour goes
     *  when the whole wall is done. */
    const print = (
      sheetsAt: readonly (readonly [HTMLCanvasElement, number, number, number, number])[],
      box: Box,
    ) => {
      if (sheetsAt.length === 0) return;
      ctx.globalCompositeOperation = "difference";
      ctx.fillStyle = "#fff";
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.globalCompositeOperation = "screen";
      for (const [sheet, x, y, w, h] of sheetsAt) {
        ctx.drawImage(sheet, x, y, w, h);
        ctx.drawImage(sheet, x, y, w, h);
      }
      ctx.globalCompositeOperation = "difference";
      ctx.fillRect(box.x, box.y, box.w, box.h);
      ctx.globalCompositeOperation = "source-over";
    };

    /** A panel's silver, before any picture: lit from its middle, or (bare) across it. */
    const silver = (box: Box, lit: boolean, turn: number) => {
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
    const bevel = (box: Box, unit: number) => {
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
      const { shot, index } = shotAt(t);
      if (index !== showing) {
        showing = index;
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
      const drawn = pictures.map((picture, slot) => draw(picture, slot, dt));

      const unit = height / 720;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#0a0a0a";
      ctx.fillRect(0, 0, width, height);
      panelsOf(shot.wall, height > width).forEach((panel: Panel, at) => {
        const box = {
          x: panel.x * width,
          y: panel.y * height,
          w: panel.w * width,
          h: panel.h * height,
        };
        const inset = shot.insets[panel.id];
        const window = inset === undefined && shot.plate.length > 0;
        if (at > 0) {
          // It casts a shadow on the panels under it.
          ctx.save();
          ctx.shadowColor = "rgba(0, 0, 0, 0.6)";
          ctx.shadowBlur = 14 * unit;
          ctx.shadowOffsetX = 2 * unit;
          ctx.shadowOffsetY = 4 * unit;
          ctx.fillStyle = "#555";
          ctx.fillRect(box.x, box.y, box.w, box.h);
          ctx.restore();
        }
        ctx.save();
        ctx.beginPath();
        ctx.rect(box.x, box.y, box.w, box.h);
        ctx.clip();
        if (window) {
          // A window on the wall's own picture, a little out of true: the studio's grey, and a
          // light behind each head.
          const [dx, dy] = [
            scatter(at, index) * WINDOW_SLIP * width,
            scatter(at + 40, index) * WINDOW_SLIP * width,
          ];
          ctx.fillStyle = "#7c7c7c";
          ctx.fillRect(box.x, box.y, box.w, box.h);
          pictures.forEach((picture) => {
            if (picture.only !== undefined) return;
            const [cx, cy] = [
              picture.box.x + picture.anchor.x + dx,
              picture.box.y + picture.anchor.y + dy,
            ];
            const halo = ctx.createRadialGradient(
              cx,
              cy,
              0,
              cx,
              cy,
              Math.min(0.95 * picture.scale, 0.8 * height),
            );
            halo.addColorStop(0, "rgba(244, 244, 244, 1)");
            halo.addColorStop(0.4, "rgba(226, 226, 226, 0.88)");
            halo.addColorStop(1, "rgba(190, 190, 190, 0)");
            ctx.fillStyle = halo;
            ctx.fillRect(box.x, box.y, box.w, box.h);
          });
          print(
            pictures.flatMap((picture, slot) => {
              const sheet = drawn[slot];
              if (picture.only !== undefined || sheet === undefined) return [];
              const { x, y, w, h } = picture.box;
              return [[sheet, x + dx, y + dy, w, h] as const];
            }),
            box,
          );
        } else {
          silver(box, inset != null, scatter(at, 7));
          const sheet = drawn[pictures.findIndex((picture) => picture.only === panel.id)];
          if (sheet !== undefined) print([[sheet, box.x, box.y, box.w, box.h]], box);
        }
        ctx.globalCompositeOperation = "source-over";
        bevel(box, unit);
        ctx.restore();
      });
      // CHIMERA's colours go: the print is black and white.
      ctx.globalCompositeOperation = "saturation";
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
      ctx.globalCompositeOperation = "source-over";
      // The film: grain, and the lens darkening towards its corners.
      if (film !== null) {
        ctx.save();
        ctx.globalAlpha = 0.09;
        ctx.globalCompositeOperation = "overlay";
        ctx.translate(-Math.random() * 160, -Math.random() * 160);
        ctx.fillStyle = film;
        ctx.fillRect(0, 0, width + 160, height + 160);
        ctx.restore();
      }
      const lens = ctx.createRadialGradient(
        width / 2,
        height / 2,
        0.35 * Math.max(width, height),
        width / 2,
        height / 2,
        0.62 * Math.max(width, height),
      );
      lens.addColorStop(0, "rgba(0, 0, 0, 0)");
      lens.addColorStop(1, "rgba(0, 0, 0, 0.32)");
      ctx.fillStyle = lens;
      ctx.fillRect(0, 0, width, height);
    };
    frame = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      for (const subject of subjects.values()) subject.singer.dispose();
      gl.dispose();
      // Browsers allow few live WebGL contexts: give this one back now.
      gl.forceContextLoss();
    };
  }, [song]);

  if (failed) return <p className="chim-wall__failed">The wall needs WebGL.</p>;
  return (
    <canvas
      ref={canvasRef}
      className="chim-wall"
      role="img"
      aria-label="The band on a wall of overlapping panels: faces, mouths and throats, cut on the bar"
    />
  );
}
