// Plan 32 Phase 1: the host's signal and battery levels on standby (PhoneConfig.signal, .battery).
import { describe, expect, it } from "vite-plus/test";
import type { ScreenModel, StatusLevel } from "../src/index";
import { bootedPhone } from "./fixtures";

function standby(screen: ScreenModel): Extract<ScreenModel, { kind: "standby" }> {
  if (screen.kind !== "standby") throw new Error(`expected standby, got ${screen.kind}`);
  return screen;
}

describe("standby signal and battery levels", () => {
  it("shows full ladders without host levels", () => {
    const screen = standby(bootedPhone().screen);
    expect(screen.signal).toBe(4);
    expect(screen.battery).toBe(4);
  });

  it("re-reads the host's levels on every tick", () => {
    let signal: StatusLevel = 2;
    let battery: StatusLevel = 1;
    const phone = bootedPhone({ signal: () => signal, battery: () => battery });
    expect(standby(phone.screen)).toMatchObject({ signal: 2, battery: 1 });
    signal = 0;
    battery = 3;
    phone.tick(5000);
    expect(standby(phone.screen)).toMatchObject({ signal: 0, battery: 3 });
  });

  it("tells subscribers when only a host level changed, and stays quiet while none does", () => {
    let signal: StatusLevel = 4;
    let battery: StatusLevel = 4;
    const phone = bootedPhone({ signal: () => signal, battery: () => battery });
    const seen: ScreenModel[] = [];
    phone.subscribe((snapshot) => seen.push(snapshot.screen));
    phone.tick(5000);
    expect(seen).toEqual([]);
    battery = 2;
    phone.tick(6000);
    expect(seen.map((screen) => standby(screen).battery)).toEqual([2]);
    signal = 1;
    phone.tick(7000);
    expect(seen.map((screen) => standby(screen).signal)).toEqual([4, 1]);
    phone.tick(8000);
    expect(seen).toHaveLength(2);
  });
});
