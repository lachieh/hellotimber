export function apiOrigin(): string {
  return import.meta.env.VITE_API_ORIGIN?.replace(/\/$/, "") ?? "";
}

export async function readApi(
  resource: "contributions" | "stats",
  signal?: AbortSignal,
): Promise<unknown> {
  const response = await fetch(`${apiOrigin()}/api/${resource}`, {
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Could not load ${resource}: ${response.status}`);
  return response.json();
}
