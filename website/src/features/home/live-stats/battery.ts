import type { StatusLevel } from "@heywood.dev/phone-core";

/**
 * The phone's standby battery ladder for a charge in percent: no bars only when empty, then one
 * bar per started quarter (1-25 % one bar, 76-100 % four). The captures only show a full battery
 * (docs/specs/stock/foundation.md, "Standby"), so how the real 3310 divides charge is unknown.
 */
export function batteryBars(level: number): StatusLevel {
  return Math.min(4, Math.ceil(level / 25)) as StatusLevel;
}
