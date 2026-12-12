// The band in panes, one head each, as CHIMERA's own pages draw a voice: light on a dark screen,
// whoever the shot list shows, laid out to fill the display.
//
// This module reaches CHIMERA's engine at import (its catalogue): load it only once
// `initChimera` has resolved.
import * as stylex from "@stylexjs/stylex";
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { instrument } from "@hellotimber/ui/tokens/color.stylex";
import { instrumentFont } from "@hellotimber/ui/tokens/font.stylex";
import { V } from "./chimera/ui/colors.ts";
import { mouthWords } from "./chimera/ui/mouthWords.ts";
import { Glow } from "./chimera/ui/render/vector.ts";
import { CAST, cueAt, headsAt, layout } from "./cast";
import type { Performer } from "./cast";
import { pointerOver } from "./pointer";
import { Singer } from "./singer";
import type { Song, Staging } from "./song";

/** Most pixels per CSS pixel a head draws at: eight heads are eight WebGL canvases. */
const MAX_DPR = 1.5;
/** A pane narrower than this for its height is filled from side to side by its head; there the
 *  lead's camera stands this much further back, to keep its hat in the picture. */
const NARROW_PANE = 0.8;
const HAT_ROOM = 1.14;
/** With more heads than this on the display, each draws every other frame. */
const FULL_RATE_HEADS = 4;

/** The band's display narrower than this (px) names each head without saying what it sings. */
const NARROW = "@container (max-width: 640px)";

const styles = stylex.create({
  heads: { position: "absolute", inset: 0, containerType: "inline-size" },
  head: { position: "absolute" },
  offstage: { display: "none" },
  /** A head's box on the display, in percent of it. */
  cell: (x: number, y: number, width: number, height: number) => ({
    left: `${x}%`,
    top: `${y}%`,
    width: `${width}%`,
    height: `${height}%`,
  }),
  fill: { display: "block", width: "100%", height: "100%" },
  // In CHIMERA's vector font (fonts.css), as its renderer writes the words at the mouths.
  label: {
    position: "absolute",
    top: 10,
    left: 12,
    margin: 0,
    color: "#4fb6f2",
    fontFamily: `"Hershey", ${instrumentFont.mono}`,
    fontSize: { default: 15, [NARROW]: 12 },
    fontWeight: 500,
    lineHeight: 1,
    letterSpacing: "0.14em",
    textTransform: "uppercase",
  },
  name: { color: "#eef6f8" },
  plays: { display: { default: null, [NARROW]: "none" } },
  failed: {
    display: "grid",
    placeItems: "center",
    height: "100%",
    margin: 0,
    color: instrument.text2,
  },
});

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
    const singer = new Singer(performer, song.tele);
    const { head, model, costume } = singer;
    const glow = new Glow();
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
    };
    // The renderer frames a head, and the fedora's brim is wider than one: in a pane the head
    // fills from side to side, the lead stands a little further off.
    const back = () => (costume !== undefined && width / height < NARROW_PANE ? HAT_ROOM : 1);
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
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      // A hidden pane has no size; a crowded display draws each head on alternate frames.
      if (width === 0 || height === 0 || ++count % strideRef.current !== 0) return;
      if (looking !== facingRef.current) pose();
      // It turns a little towards the pointer, from where it is on the page.
      singer.turnTo(pointerOver(wrap));
      singer.stand(back());
      const dt = singer.update(song.time(), now);
      const { shape, artic } = singer;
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
      singer.dispose();
      gl.dispose();
      // Browsers allow few live WebGL contexts: give this one back now.
      gl.forceContextLoss();
    };
  }, [performer, song]);

  return (
    <div ref={wrapRef} {...stylex.props(styles.fill)}>
      {failed ? (
        <p {...stylex.props(styles.failed)}>This head needs WebGL.</p>
      ) : (
        <canvas
          ref={canvasRef}
          {...stylex.props(styles.fill)}
          role="img"
          aria-label={`${performer.name}, ${performer.plays}`}
        />
      )}
    </div>
  );
}

/** The band on the display: the heads of whoever the shot list shows, laid out to fill it. */
export default function Heads({ song, staging }: { song: Song; staging: Staging }) {
  const stage = useRef<HTMLDivElement>(null);
  // What the listener asks for shows at once; the song's own cuts when `cut` next looks.
  const shown = headsAt(song.time(), staging.layout, staging.on).join(" ");
  const [, cut] = useState(shown);
  const [aspect, setAspect] = useState(16 / 9);

  useEffect(() => {
    const el = stage.current;
    if (el === null) return;
    const observer = new ResizeObserver(() => {
      if (el.clientHeight > 0) setAspect(el.clientWidth / el.clientHeight);
    });
    observer.observe(el);
    // The shot list is in bars: looking a few times a beat is in time.
    const tick = setInterval(
      () => cut(headsAt(song.time(), staging.layout, staging.on).join(" ")),
      40,
    );
    return () => {
      observer.disconnect();
      clearInterval(tick);
    };
  }, [song, staging]);

  const cells = new Map(
    layout(shown === "" ? [] : shown.split(" "), aspect).map((cell) => [cell.id, cell]),
  );
  const stride = cells.size > FULL_RATE_HEADS ? 2 : 1;
  return (
    <div ref={stage} {...stylex.props(styles.heads)}>
      {CAST.map((performer) => {
        const cell = cells.get(performer.id);
        const place =
          cell === undefined
            ? styles.offstage
            : styles.cell(cell.x * 100, cell.y * 100, cell.width * 100, cell.height * 100);
        // A head looks into the display: those right of its middle face left.
        const facing = cell !== undefined && cell.x + cell.width / 2 > 0.51 ? -1 : 1;
        return (
          <div
            key={performer.id}
            {...stylex.props(styles.head, place)}
            data-head={performer.id}
            data-shown={cell === undefined ? undefined : ""}
          >
            <Head performer={performer} song={song} facing={facing} stride={stride} />
            <p {...stylex.props(styles.label)}>
              <span {...stylex.props(styles.name)}>{performer.name}</span>{" "}
              <span {...stylex.props(styles.plays)}>{performer.plays}</span>
            </p>
          </div>
        );
      })}
    </div>
  );
}
