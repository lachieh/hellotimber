import { LACHLAN, PEOPLE } from "../../about/people";
import type { PhoneSection } from "../../sections/section";

/** A phone-book number, spaced as it's read. */
const spaced = (number: string) => number.replace(/^(\d{4})(\d{3})(\d{3})$/, "$1 $2 $3");

/** Lachlan's number on the phone, spaced as it's read. */
export const LACHLAN_NUMBER = spaced(LACHLAN.number);

/** Everyone in the phone book, by name and number. */
const CONTACTS = PEOPLE.map((person) => ({ label: person.name, value: spaced(person.number) }));

export const CHAT = {
  kind: "phone",
  id: "chat",
  label: "Chat",
  route: "/contact/chat",
  summary: "txt me! or maybe ur 2 boring?",
  description: "Text Lachlan Heywood, or a recruiter from 2000, from a working Nokia 3310.",
  specs: CONTACTS,
  page: [
    {
      kind: "text",
      text: "I've set this up so anyone can send me a message. Pick Lachlan from the phone book or type my number on the Nokia. You'll see my reply here, even if you come back later in the same browser. Keep cookies and site data enabled. Recruiter Rachel and Y2K Support reply automatically.",
    },
    { kind: "specs", specs: CONTACTS },
  ],
  guide: [
    { label: "Search", value: "Pick Lachlan from the phone book" },
    { label: "0-9", value: `Or type ${LACHLAN_NUMBER}` },
    { label: "OK", value: "Middle key (Enter), then type with 0-9" },
    { label: "C", value: "Back (Esc or Backspace)" },
  ],
} as const satisfies PhoneSection;
