import "@tanstack/react-start/server-only";
import { isRecord, type Place, type Reading } from "./status";

export interface Song {
  track: string;
  artist: string;
  playing: boolean;
}

export interface Weather {
  code: number;
  temperature: number;
  high: number;
  low: number;
}

const LISTENBRAINZ = "https://api.listenbrainz.org/1/user/lachie_h/";
const GEOCODING = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST = "https://api.open-meteo.com/v1/forecast";

async function json(url: string, request: typeof fetch): Promise<unknown> {
  const response = await request(url, { signal: AbortSignal.timeout(4000) });
  if (!response.ok) throw new Error(`Provider returned ${response.status}`);
  return response.json();
}

async function listen(
  endpoint: string,
  playing: boolean,
  request: typeof fetch,
): Promise<Song | undefined> {
  const data = await json(LISTENBRAINZ + endpoint, request);
  if (!isRecord(data) || !isRecord(data.payload) || !Array.isArray(data.payload.listens)) {
    throw new Error("Invalid ListenBrainz response");
  }
  const [listen] = data.payload.listens;
  if (data.payload.listens.length === 0) return;
  if (!isRecord(listen) || !isRecord(listen.track_metadata)) {
    throw new Error("Missing track metadata");
  }
  const { track_name: track, artist_name: artist } = listen.track_metadata;
  if (typeof track !== "string" || !track || typeof artist !== "string" || !artist) {
    throw new Error("Invalid track metadata");
  }
  return { track, artist, playing };
}

export async function fetchSong(request: typeof fetch = fetch) {
  const [playing, history] = await Promise.allSettled([
    listen("playing-now", true, request),
    listen("listens?count=1", false, request),
  ]);
  if (playing.status === "fulfilled" && playing.value) return playing.value;
  if (history.status === "fulfilled" && history.value) return history.value;
  if (playing.status === "rejected") throw playing.reason;
  if (history.status === "rejected") throw history.reason;
}

const US_REGIONS: Readonly<Record<string, string>> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
};

function normalize(value: string) {
  return value.normalize("NFC").trim().toLowerCase();
}

export async function geocodePlace(place: Place, request: typeof fetch = fetch) {
  const query = new URLSearchParams({
    name: place.city,
    countryCode: place.country,
    count: "20",
    language: "en",
  });
  const data = await json(`${GEOCODING}?${query}`, request);
  if (!isRecord(data) || !Array.isArray(data.results)) return;
  const region =
    place.country === "US"
      ? (US_REGIONS[place.region.toUpperCase()] ?? place.region)
      : place.region;
  for (const result of data.results) {
    if (!isRecord(result)) continue;
    const { name, country_code, admin1, latitude, longitude, timezone } = result;
    if (
      typeof name !== "string" ||
      normalize(name) !== normalize(place.city) ||
      country_code !== place.country ||
      typeof admin1 !== "string" ||
      normalize(admin1) !== normalize(region) ||
      typeof latitude !== "number" ||
      !Number.isFinite(latitude) ||
      typeof longitude !== "number" ||
      !Number.isFinite(longitude) ||
      typeof timezone !== "string" ||
      !timezone
    )
      continue;
    // Validate the time zone before it can reach the clock.
    new Intl.DateTimeFormat("en-US", { timeZone: timezone });
    return { latitude, longitude, timezone };
  }
}

export async function fetchWeather(
  { latitude, longitude, timezone }: NonNullable<Awaited<ReturnType<typeof geocodePlace>>>,
  request: typeof fetch = fetch,
): Promise<Weather> {
  const query = new URLSearchParams({
    latitude: String(latitude),
    longitude: String(longitude),
    timezone,
    current: "temperature_2m,weather_code",
    daily: "temperature_2m_max,temperature_2m_min",
    temperature_unit: "fahrenheit",
    forecast_days: "1",
  });
  const data = await json(`${FORECAST}?${query}`, request);
  if (!isRecord(data) || !isRecord(data.current) || !isRecord(data.daily)) {
    throw new Error("Invalid weather response");
  }
  const { temperature_2m: temperature, weather_code: code } = data.current;
  const low: unknown = Array.isArray(data.daily.temperature_2m_min)
    ? data.daily.temperature_2m_min[0]
    : undefined;
  const high: unknown = Array.isArray(data.daily.temperature_2m_max)
    ? data.daily.temperature_2m_max[0]
    : undefined;
  if (
    typeof temperature !== "number" ||
    !Number.isFinite(temperature) ||
    typeof code !== "number" ||
    !Number.isInteger(code) ||
    typeof low !== "number" ||
    !Number.isFinite(low) ||
    typeof high !== "number" ||
    !Number.isFinite(high)
  )
    throw new Error("Invalid weather measurements");
  return { code, temperature, high, low };
}

export function cachedReading<T>(
  ttl: number,
  load: () => Promise<T | undefined>,
  failureTtl = ttl,
) {
  let reading: Reading<T> | undefined;
  let retryAt = 0;
  let pending: Promise<Reading<T> | undefined> | undefined;
  return () => {
    if (pending) return pending;
    if (Date.now() < retryAt) return Promise.resolve(reading);
    pending = load()
      .then((value) => {
        if (value !== undefined) reading = { value, updatedAt: new Date().toISOString() };
        retryAt = Date.now() + ttl;
        return reading;
      })
      .catch(() => {
        retryAt = Date.now() + failureTtl;
        return reading;
      })
      .finally(() => {
        pending = undefined;
      });
    return pending;
  };
}
