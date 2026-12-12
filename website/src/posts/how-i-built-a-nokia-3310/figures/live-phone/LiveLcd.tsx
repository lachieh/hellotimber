import type { StyleXStyles } from "@stylexjs/stylex";
import type { ReactNode } from "react";
import type { FigureFirmware } from "./figure-phone";
import { Figure } from "@heywood.dev/ui/figures/Figure";
import { Keypad } from "../../../../features/phone/components/Keypad";
import { LcdScreen } from "../../../../features/phone/components/Lcd";
import { FigurePhoneProvider, useFigurePhoneContext } from "./use-figure-phone";
import { PhoneFrame } from "../../../../features/phone/components/PhoneFrame";

function LiveLcdBody({
  firmware = "home",
  digits = false,
  sideBySide = false,
}: {
  firmware?: FigureFirmware;
  digits?: boolean;
  sideBySide?: boolean;
}) {
  const phone = useFigurePhoneContext();
  const which = firmware === "home" ? "the homepage firmware" : "the stock v6.39 firmware";
  return (
    <PhoneFrame sideBySide={sideBySide} ref={phone.frameRef}>
      <LcdScreen label={`A live Nokia 3310 screen running ${which}`} />
      <Keypad digits={digits} />
    </PhoneFrame>
  );
}

/**
 * A live 84×48 LCD: the real firmware and the real painter, no 3D, with the phone's keys under it
 * (or beside it, `sideBySide`). `start` opens a phone path first; `digits` adds the number keys;
 * `t9` loads T9 English.
 */
export function LiveLcd({
  firmware = "home",
  start,
  t9 = false,
  caption,
  style,
  ...props
}: Parameters<typeof LiveLcdBody>[0] & {
  caption: ReactNode;
  style?: StyleXStyles;
  start?: string;
  t9?: boolean;
}) {
  return (
    <Figure caption={caption} style={style}>
      <FigurePhoneProvider firmware={firmware} start={start} t9={t9}>
        <LiveLcdBody firmware={firmware} {...props} />
      </FigurePhoneProvider>
    </Figure>
  );
}
