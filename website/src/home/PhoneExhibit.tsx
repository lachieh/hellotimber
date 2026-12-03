import { HANDSET } from "@hellotimber/phone-3d/sketch";
import { ClientOnly } from "@tanstack/react-router";
import { Suspense, useEffect, useState } from "react";
import { ScreenMirror } from "../components/phone/ScreenMirror";
import PhoneSlot from "./phone/PhoneSlot";
import { getHomeRuntime } from "./phone/runtime";
import type { HomeView } from "./view";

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
  return (
    <section className="cat-exhibit" aria-label="The phone" aria-describedby="cat-phone-caption">
      <div className="cat-exhibit__stage">
        <div className="cat-exhibit__shadow" aria-hidden="true" />
        <PhoneSlot />
      </div>
      <div className="cat-exhibit__caption" id="cat-phone-caption">
        {view?.kind === "docked" ? (
          <p className="cat-caption">
            The phone at {view.section.label}. <kbd>C</kbd> goes back to the menu.
          </p>
        ) : (
          <p className="cat-caption">
            <span className="cat-caption__fig">Fig. 1</span> Nokia 3310, front. {HANDSET_SIZE}.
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
