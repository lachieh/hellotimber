import { start } from "../features/shell/analytics";

export function apiOrigin(): string {
  return import.meta.env.VITE_API_ORIGIN?.replace(/\/$/, "") ?? "";
}

// Bound the startup delay once per page, even if a blocker stalls the SDK download.
let startup: Promise<void> | undefined;

async function waitForTracing() {
  const ready = start();
  if (ready) {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const fallback = new Promise<void>((resolve) => {
      timeout = setTimeout(resolve, 500);
    });
    await Promise.race([ready, fallback]).finally(() => clearTimeout(timeout));
  }
}

export async function fetchApi(input: string, init: RequestInit) {
  await (startup ??= waitForTracing());
  return fetch(input, init);
}

export async function readApi(
  resource: "contributions" | "stats",
  signal?: AbortSignal,
): Promise<unknown> {
  const response = await fetchApi(`${apiOrigin()}/api/${resource}`, {
    cache: "no-store",
    signal: signal ?? AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`Could not load ${resource}: ${response.status}`);
  return response.json();
}
