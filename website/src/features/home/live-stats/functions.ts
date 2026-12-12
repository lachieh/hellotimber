import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { readLiveStats } from "./read.server";

export const getLiveStats = createServerFn({ method: "GET" }).handler(() => {
  setResponseHeader("Cache-Control", "no-store");
  return readLiveStats();
});

export type LiveStats = Awaited<ReturnType<typeof getLiveStats>>;
