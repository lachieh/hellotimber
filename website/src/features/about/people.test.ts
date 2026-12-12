import { describe, expect, it } from "vite-plus/test";
import { missingStockGlyphs } from "@hellotimber/nokia-os";
import { PEOPLE, personByNumber } from "./people";

describe("portfolio personas", () => {
  it("keeps the phone book stable and limits canned replies to fictional contacts", () => {
    expect(PEOPLE.map(({ id }) => id)).toEqual(["lachlan", "recruiter-rachel", "y2k-support"]);
    expect(PEOPLE.map(({ number }) => number)).toEqual(["0491570006", "0491570156", "0491570157"]);
    for (const person of PEOPLE) {
      expect(personByNumber(person.number)).toBe(person);
      if (person.kind === "owner") continue;
      expect(person.system).toContain("160");
      expect(person.system).toContain("plain ASCII");
      expect(person.canned.length).toBeGreaterThan(0);
      for (const reply of person.canned) {
        expect(reply.length).toBeLessThanOrEqual(160);
        expect(reply).toMatch(/^[\x20-\x7e]+$/);
        expect(missingStockGlyphs(reply, "small")).toEqual([]);
      }
    }
    expect(personByNumber("0491570006")?.kind).toBe("owner");
    expect(personByNumber("112")).toBeUndefined();
  });
});
