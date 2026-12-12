import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { setHomeBattery } from "../../phone/home-runtime";
import { batteryBars } from "./battery";
import { getLiveStats, type LiveStats } from "./functions";

const MINUTE = 60_000;

function retainReadings(previous: LiveStats, next: LiveStats): LiveStats {
  const place = next.place ?? previous.place;
  const sameCity = JSON.stringify(place?.value) === JSON.stringify(previous.place?.value);
  return {
    readAt: next.readAt,
    place,
    weather: next.weather ?? (sameCity ? previous.weather : undefined),
    timeZone: next.timeZone ?? (sameCity ? previous.timeZone : undefined),
    song: next.song ?? previous.song,
    contributions: next.contributions ?? previous.contributions,
    battery: next.battery ?? previous.battery,
  };
}

export function useLiveStats(initial: LiveStats) {
  const refresh = useServerFn(getLiveStats);
  const [stats, setStats] = useState(initial);

  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    let pending = false;
    let active = true;
    async function update() {
      if (document.hidden || pending) return;
      pending = true;
      try {
        const next = await refresh();
        if (active) setStats((previous) => retainReadings(previous, next));
      } catch {
        // A failed refresh leaves the currently visible readings in place.
      } finally {
        pending = false;
      }
    }
    function schedule() {
      clearInterval(interval);
      if (!document.hidden) interval = setInterval(update, MINUTE);
    }
    function visibilityChanged() {
      schedule();
      void update();
    }
    schedule();
    document.addEventListener("visibilitychange", visibilityChanged);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", visibilityChanged);
    };
  }, [refresh]);

  // The homepage phone's battery ladder follows the same reading as the spread's Battery row.
  const level = stats.battery?.value.level;
  useEffect(() => {
    if (level !== undefined) setHomeBattery(batteryBars(level));
  }, [level]);

  return stats;
}
