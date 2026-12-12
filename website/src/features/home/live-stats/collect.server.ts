import "@tanstack/react-start/server-only";
import type { ContributionHistory } from "../../../posts/how-i-built-a-nokia-3310/contributions/data";
import { cachedReading, fetchSong, fetchWeather, geocodePlace } from "./sources.server";
import type { Place, Reading, Status } from "./status";
import type { StatusStore } from "./store.server";

const getSong = cachedReading(60_000, fetchSong, 10_000);
let lastStatus: Status | null = null;
let location: { key: string; read: ReturnType<typeof locationReader> } | undefined;

function locationReader(place: Place) {
  let weather: Reading<Awaited<ReturnType<typeof fetchWeather>>> | undefined;
  let timeZone: Reading<string> | undefined;
  return cachedReading(30 * 60_000, async () => {
    const geocoded = await geocodePlace(place);
    if (!geocoded) return;
    timeZone = { value: geocoded.timezone, updatedAt: new Date().toISOString() };
    try {
      const conditions = await fetchWeather(geocoded);
      weather = { value: conditions, updatedAt: new Date().toISOString() };
    } catch {
      // Keep the previous forecast for this city if Open-Meteo is unavailable.
    }
    return { timeZone, weather };
  });
}

async function getLocation(place: Place | undefined) {
  if (!place) return;
  const key = JSON.stringify(place);
  if (location?.key !== key) location = { key, read: locationReader(place) };
  return location.read();
}

async function readStatus(store: Pick<StatusStore, "read">) {
  try {
    lastStatus = await store.read();
  } catch {
    // A storage outage shouldn't take down the spread.
  }
  return lastStatus;
}

function getTotal(history: ContributionHistory) {
  return {
    value: history.months.reduce((total, { count }) => total + count, 0),
    updatedAt: history.fetchedAt,
  };
}

export async function collectLiveStats(
  store: Pick<StatusStore, "read">,
  history: () => Promise<ContributionHistory>,
) {
  const [status, song, contributions] = await Promise.all([
    readStatus(store),
    getSong(),
    history()
      .then(getTotal)
      .catch(() => undefined),
  ]);
  const location = await getLocation(status?.place?.value);
  return {
    readAt: new Date().toISOString(),
    place: status?.place,
    battery: status?.battery,
    timeZone: location?.value.timeZone,
    weather: location?.value.weather,
    song,
    contributions,
  };
}
