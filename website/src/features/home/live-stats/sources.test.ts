import { afterEach, expect, it, vi } from "vite-plus/test";
import forecast from "./fixtures/forecast.json";
import geocoding from "./fixtures/geocoding.json";
import listens from "./fixtures/listens.json";
import playing from "./fixtures/playing.json";
import { cachedReading, fetchSong, fetchWeather, geocodePlace } from "./sources.server";

afterEach(() => vi.useRealTimers());

it("falls back to the latest recorded listen and uses the public account", async () => {
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(playing))
    .mockResolvedValueOnce(Response.json(listens));
  expect(await fetchSong(request)).toEqual({
    artist: "The Chemical Brothers, Q-Tip",
    track: "Go",
    playing: false,
  });
  expect(request.mock.calls.map(([url]) => url)).toEqual([
    "https://api.listenbrainz.org/1/user/lachie_h/playing-now",
    "https://api.listenbrainz.org/1/user/lachie_h/listens?count=1",
  ]);
});

it("uses a current track without fetching listen history", async () => {
  const request = vi.fn<typeof fetch>().mockResolvedValue(
    Response.json({
      payload: { ...playing.payload, listens: listens.payload.listens },
    }),
  );
  expect(await fetchSong(request)).toMatchObject({ track: "Go", playing: true });
  expect(request).toHaveBeenCalledTimes(1);
});

it("resolves Atlanta in the requested state and reads the forecast in local time", async () => {
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(geocoding))
    .mockResolvedValueOnce(Response.json(forecast));
  const city = await geocodePlace({ city: "Atlanta", region: "GA", country: "US" }, request);
  expect(city).toEqual({ latitude: 33.749, longitude: -84.38798, timezone: "America/New_York" });
  if (!city) throw new Error("Expected Atlanta");
  expect(await fetchWeather(city, request)).toEqual({
    code: 0,
    temperature: 42.8,
    high: 54,
    low: 38.8,
  });
  expect(request.mock.calls[1]?.[0]).toContain("timezone=America%2FNew_York");
});

it("coalesces requests, waits until expiry and retains the last reading through failure", async () => {
  vi.setSystemTime(new Date("2026-12-12T01:30:00Z"));
  const load = vi.fn().mockResolvedValueOnce("first").mockRejectedValueOnce(new Error("offline"));
  const read = cachedReading(60_000, load);
  const first = { value: "first", updatedAt: new Date().toISOString() };
  expect(await Promise.all([read(), read()])).toEqual([first, first]);
  vi.setSystemTime(Date.now() + 59_999);
  expect(await read()).toEqual(first);
  expect(load).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 1);
  expect(await read()).toEqual(first);
  expect(load).toHaveBeenCalledTimes(2);
});
