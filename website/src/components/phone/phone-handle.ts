import type { PhoneKey } from "@hellotimber/phone-core";

/** What the LCD and the keypad need of a live phone, whoever runs it. */
export interface PhoneHandle {
  /** Where the LCD canvas goes. */
  readonly screenRef: (element: HTMLElement | null) => void;
  readonly status: "waiting" | "loading" | "ready" | "failed";
  /** The LCD as text, for the live region. */
  readonly text: string;
  input(key: PhoneKey, action: "down" | "up"): void;
}
