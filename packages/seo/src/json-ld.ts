import type { Thing, WithContext } from "schema-dts";
import type { HeadScript } from "./head";

export function jsonLd<T extends Thing>(value: WithContext<T>) {
  return {
    type: "application/ld+json",
    children: JSON.stringify(value),
  } satisfies HeadScript;
}
