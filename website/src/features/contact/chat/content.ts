import { PEOPLE } from "../../about/people";
import type { PhoneSection } from "../../sections/section";

/** Lachlan's persona number on the phone, spaced as it's read. */
export const LACHLAN_NUMBER = PEOPLE[0].number.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");

export const CHAT = {
  kind: "phone",
  id: "chat",
  label: "Chat",
  route: "/contact/chat",
  summary: "Text Lachlan from the phone. Replies arrive as SMS.",
  description: "Text Lachlan Heywood, or a recruiter from 2000, from a working Nokia 3310.",
  specs: [
    { label: "Lachlan", value: LACHLAN_NUMBER },
    { label: "Replies", value: "One SMS, 160 characters" },
    { label: "Also on", value: "Recruiter Rachel, Y2K Support" },
  ],
  guide: [
    { label: "Search", value: "Pick Lachlan from the phone book" },
    { label: "0-9", value: `Or type ${LACHLAN_NUMBER}` },
    { label: "OK", value: "Middle key (Enter), then type with 0-9" },
    { label: "C", value: "Back (Esc or Backspace)" },
  ],
} as const satisfies PhoneSection;
