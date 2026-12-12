import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { apiOrigin, readApi } from "../../../app/api";
import { readLiveStats } from "./read.server";
import { isRecord, parsePush, type Reading } from "./status";

const localStats = createServerFn({ method: "GET" }).handler(() => {
  setResponseHeader("Cache-Control", "no-store");
  return readLiveStats();
});

export type LiveStats = Awaited<ReturnType<typeof localStats>>;

export function initialLiveStats() {
  return apiOrigin() ? null : localStats();
}

function timestamp(value: unknown): value is string {
  return typeof value === "string" && Number.isFinite(Date.parse(value));
}

function reading<T>(
  row: unknown,
  parse: (value: unknown) => T | undefined,
): Reading<T> | undefined {
  if (!isRecord(row) || !timestamp(row.updatedAt)) return;
  const value = parse(row.value);
  if (value !== undefined) return { value, updatedAt: row.updatedAt };
}

export async function getLiveStats(): Promise<LiveStats> {
  if (!apiOrigin()) return localStats();
  const data = await readApi("stats");
  if (!isRecord(data) || !timestamp(data.readAt)) throw new Error("Invalid live stats");
  return {
    readAt: data.readAt,
    place: reading(data.place, (place) => parsePush({ place })?.place),
    battery: reading(data.battery, (battery) => parsePush({ battery })?.battery),
    timeZone: reading(data.timeZone, (timeZone) => {
      if (typeof timeZone !== "string") return;
      try {
        return new Intl.DateTimeFormat("en-US", { timeZone }).resolvedOptions().timeZone;
      } catch {
        return;
      }
    }),
    contributions: reading(data.contributions, (total) =>
      typeof total === "number" && Number.isSafeInteger(total) && total >= 0 ? total : undefined,
    ),
    song: reading(data.song, (song) => {
      if (!isRecord(song)) return;
      const { track, artist, playing } = song;
      if (typeof track === "string" && typeof artist === "string" && typeof playing === "boolean")
        return { track, artist, playing };
    }),
    weather: reading(data.weather, (weather) => {
      if (!isRecord(weather)) return;
      const { code, temperature, high, low } = weather;
      if (
        typeof code === "number" &&
        typeof temperature === "number" &&
        typeof high === "number" &&
        typeof low === "number" &&
        [code, temperature, high, low].every(Number.isFinite)
      )
        return { code, temperature, high, low };
    }),
  };
}
