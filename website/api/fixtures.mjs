export * from "./worker.ts";
export { default } from "./worker.ts";
globalThis.fetch = async (input) => {
  const url = new URL(input);
  if (url.hostname === "api.listenbrainz.org")
    return Response.json({
      payload: { listens: [{ track_metadata: { artist_name: "Test", track_name: "Track" } }] },
    });
  const today = new Date().toISOString().slice(0, 10);
  if (url.hostname === "api.github.com") return Response.json({ created_at: today + "T00:00:00Z" });
  if (url.hostname === "github.com")
    return new Response(`<td data-date="${today}" data-count="4"></td>`);
  throw new Error("Unexpected provider");
};
