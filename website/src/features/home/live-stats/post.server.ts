import "@tanstack/react-start/server-only";
import { statusIngest } from "./ingest.server";
import { statusStore } from "./store.server";

export function postStatus(context: { request: Request }) {
  return statusIngest({ key: process.env.STATUS_INGEST_KEY, store: statusStore() })(context);
}
