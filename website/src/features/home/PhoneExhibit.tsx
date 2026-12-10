import { rhythm, type as typography } from "../../tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Kbd } from "../../components/Kbd";
import { color, media, page } from "@hellotimber/instrument-ui/tokens.stylex";
import { HANDSET } from "@hellotimber/phone-3d/sketch";
import { ClientOnly } from "@tanstack/react-router";
import { Suspense, useEffect, useState } from "react";
import { ScreenMirror } from "../../components/phone/ScreenMirror";
import PhoneSlot from "../phone/PhoneSlot";
import { getHomeRuntime } from "../phone/home-runtime";
import { SECTIONS } from "../../content/sections";
import type { HomeView } from "./view";

const styles = stylex.create({
  exhibit: {
    gridArea: "exhibit",
    position: { default: "sticky", [media.narrow]: "relative" },
    top: { default: rhythm.four, [media.narrow]: 0 },
    zIndex: 1,
    // The handset spans 0.87 of its stage, centred: lift it to the row's top.
    marginTop: { default: "calc(var(--stage) * -0.065)", [media.narrow]: rhythm.three },
    marginInline: { default: 0, [media.narrow]: 0 },
    marginBottom: { default: 0, [media.narrow]: rhythm.seven },
    justifySelf: { default: null, [media.narrow]: "center" },
  },
  docked: {
    justifySelf: { default: null, [media.narrow]: "stretch" },
    display: { default: null, [media.narrow]: "grid" },
    gridTemplateColumns: { default: null, [media.narrow]: "minmax(0, 1fr)" },
    justifyItems: { default: null, [media.narrow]: "center" },
    alignItems: { default: null, [media.narrow]: "center" },
    gap: { default: null, [media.narrow]: rhythm.three },
    marginTop: { default: "calc(var(--stage) * -0.065)", [media.narrow]: rhythm.step },
    marginBottom: { default: null, [media.narrow]: rhythm.five },
    paddingBlock: { default: null, [media.narrow]: rhythm.step },
    paddingInline: { default: null, [media.narrow]: 0 },
    borderBottomWidth: { default: null, [media.narrow]: 1 },
    borderBottomStyle: { default: null, [media.narrow]: "solid" },
    borderBottomColor: { default: null, [media.narrow]: color.hairline },
  },
  // A vertical swipe scrolls the page; taps still reach the keys.
  stage: {
    position: "relative",
    height: "var(--stage)",
    width: {
      default: "calc(var(--stage) * 0.55)",
      [media.narrow]: `min(100vw - 2 * ${page.margin}, calc(var(--stage) * 0.55))`,
    },
    marginInline: { default: null, [media.narrow]: "auto" },
    touchAction: "pan-y",
  },
  // PhoneSlot writes the rest and leap variables as the phone lifts off the paper.
  shadow: {
    "--rest": "var(--phone-rest, 0)",
    "--leap": "var(--phone-leap, 0)",
    position: "absolute",
    zIndex: 0,
    left: "50%",
    top: "50%",
    width: "calc(var(--stage) * 0.36)",
    height: "calc(var(--stage) * 0.8)",
    translate:
      "calc(-50% + var(--rest) * 18px + var(--leap) * 26px) calc(-50% + var(--rest) * 24px + var(--leap) * 32px)",
    borderRadius: "46% 46% 40% 40% / 22% 22% 18% 18%",
    backgroundColor: "oklch(21% 0.004 95 / 0.28)",
    filter: "blur(calc(2px + var(--rest) * 16px + var(--leap) * 12px))",
    opacity: "var(--rest)",
    pointerEvents: "none",
  },
  caption: {
    // The caption must never widen the phone's column; clear the drawing's width dimension.
    contain: "inline-size",
    width: "100%",
    marginTop: { default: rhythm.four, [media.narrow]: rhythm.six },
    paddingTop: rhythm.step,
    borderTopWidth: 1,
    borderTopStyle: "solid",
    borderTopColor: color.hairline,
  },
  dockedCaption: {
    position: { default: null, [media.narrow]: "relative" },
    zIndex: { default: null, [media.narrow]: 2 },
    width: { default: "100%", [media.narrow]: "auto" },
    margin: { default: null, [media.narrow]: 0 },
    marginTop: { default: rhythm.four, [media.narrow]: 0 },
    padding: { default: null, [media.narrow]: 0 },
    paddingTop: { default: "0.5rem", [media.narrow]: 0 },
    borderWidth: { default: null, [media.narrow]: 0 },
    borderTopWidth: { default: 1, [media.narrow]: 0 },
    borderStyle: { default: null, [media.narrow]: "none" },
    borderTopStyle: { default: "solid", [media.narrow]: "none" },
    borderColor: { default: null, [media.narrow]: "currentColor" },
    borderTopColor: { default: color.hairline, [media.narrow]: "currentColor" },
    contain: { default: "inline-size", [media.narrow]: "none" },
  },
  captionText: {
    fontSize: typography.label,
    lineHeight: rhythm.three,
    color: color.ink2,
    textWrap: "pretty",
  },
  figure: { marginRight: "0.35em", color: color.ink, fontWeight: 600 },
  key: { color: color.ink, fontKerning: "auto" },
});

const HANDSET_SIZE = `${HANDSET.heightMm} × ${HANDSET.widthMm} × ${HANDSET.depthMm} mm, ${HANDSET.weightG} g`;

function LiveScreen() {
  const { phone, describe } = getHomeRuntime();
  const [text, setText] = useState("");
  useEffect(() => {
    setText(describe(phone.screen));
    return phone.subscribe((snap) => setText(describe(snap.screen)));
  }, [phone, describe]);
  return <ScreenMirror>{text}</ScreenMirror>;
}

export function PhoneExhibit({ view }: { view: HomeView | undefined }) {
  const parent =
    view?.kind === "docked"
      ? SECTIONS.find(({ route }) => view.section.route.startsWith(`${route}/`))
      : undefined;
  return (
    <section
      aria-label="The phone"
      aria-describedby="cat-phone-caption"
      {...stylex.props(styles.exhibit, view?.kind === "docked" && styles.docked)}
    >
      <div {...stylex.props(styles.stage)}>
        <div aria-hidden="true" {...stylex.props(styles.shadow)} />
        <PhoneSlot />
      </div>
      <div
        id="cat-phone-caption"
        {...stylex.props(styles.caption, view?.kind === "docked" && styles.dockedCaption)}
      >
        {view?.kind === "docked" ? (
          <p {...stylex.props(styles.captionText)}>
            The phone at {view.section.label}. <Kbd style={styles.key}>C</Kbd> goes back to{" "}
            {parent?.label ?? "the menu"}.
          </p>
        ) : (
          <p {...stylex.props(styles.captionText)}>
            <span {...stylex.props(styles.figure)}>Fig. 1</span> Nokia 3310, front. {HANDSET_SIZE}.
            Shown at about actual size.
          </p>
        )}
      </div>
      <ClientOnly>
        <Suspense>
          <LiveScreen />
        </Suspense>
      </ClientOnly>
    </section>
  );
}
