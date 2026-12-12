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

it("prefers the current track when listen history fails", async () => {
  const request = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(
      Response.json({
        payload: { ...playing.payload, listens: listens.payload.listens },
      }),
    )
    .mockRejectedValueOnce(new Error("history unavailable"));
  expect(await fetchSong(request)).toMatchObject({ track: "Go", playing: true });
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

it("serves the last listen when playing-now times out", async () => {
  const request = vi.fn<typeof fetch>(async (url) => {
    if (url === "https://api.listenbrainz.org/1/user/lachie_h/playing-now") {
      throw new DOMException("Request timed out", "TimeoutError");
    }
    return Response.json(listens);
  });
  expect(await fetchSong(request)).toMatchObject({ track: "Go", playing: false });
});

it("retries a failed first song read before the success cache would expire", async () => {
  vi.setSystemTime(new Date("2026-12-12T01:30:00Z"));
  const load = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(new Error("ListenBrainz unavailable"))
    .mockResolvedValueOnce("Go");
  const read = cachedReading(60_000, load, 10_000);
  expect(await read()).toBeUndefined();
  vi.setSystemTime(Date.now() + 9_999);
  expect(await read()).toBeUndefined();
  expect(load).toHaveBeenCalledTimes(1);
  vi.setSystemTime(Date.now() + 1);
  expect(await read()).toEqual({ value: "Go", updatedAt: new Date().toISOString() });
  vi.setSystemTime(Date.now() + 10_000);
  expect((await read())?.value).toBe("Go");
  expect(load).toHaveBeenCalledTimes(2);
});
