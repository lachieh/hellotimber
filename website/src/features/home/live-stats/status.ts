export interface Battery {
  level: number;
  charging: boolean;
}

export interface Place {
  city: string;
  region: string;
  country: string;
}

interface Push {
  battery?: Battery;
  place?: Place;
  sentAt?: string;
}

export interface Reading<T> {
  value: T;
  updatedAt: string;
}

export interface Status {
  battery?: Reading<Battery>;
  place?: Reading<Place>;
  receivedAt: string;
  sentAt?: string;
  rate: { key: string; requests: number[] };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function hasOnly(value: Record<string, unknown>, keys: string[]): boolean {
  return Object.keys(value).every((key) => keys.includes(key));
}

function isPlaceName(value: unknown): value is string {
  return (
    typeof value === "string" && value.length <= 100 && /^\p{L}[\p{L}\p{M} .’'()-]*$/u.test(value)
  );
}

function isTimestamp(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const match = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.\d{1,3})?(Z|[+-]\d{2}:\d{2})$/.exec(
    value,
  );
  if (!match || !Number.isFinite(Date.parse(value))) return false;
  const local = Date.parse(`${match[1]}Z`);
  return Number.isFinite(local) && new Date(local).toISOString().slice(0, 19) === match[1];
}

export function parsePush(value: unknown): Push | undefined {
  if (!isRecord(value) || !hasOnly(value, ["battery", "place", "sentAt"])) return;
  const push: Push = {};
  if ("battery" in value) {
    const battery = value.battery;
    if (
      !isRecord(battery) ||
      !hasOnly(battery, ["level", "charging"]) ||
      typeof battery.level !== "number" ||
      !Number.isFinite(battery.level) ||
      battery.level < 0 ||
      battery.level > 100 ||
      typeof battery.charging !== "boolean"
    )
      return;
    push.battery = { level: battery.level, charging: battery.charging };
  }
  if ("place" in value) {
    const place = value.place;
    if (
      !isRecord(place) ||
      !hasOnly(place, ["city", "region", "country"]) ||
      !isPlaceName(place.city) ||
      !isPlaceName(place.region) ||
      typeof place.country !== "string" ||
      !/^[A-Z]{2}$/.test(place.country)
    )
      return;
    push.place = { city: place.city, region: place.region, country: place.country };
  }
  if ("sentAt" in value) {
    if (!isTimestamp(value.sentAt)) return;
    push.sentAt = value.sentAt;
  }
  return push;
}

export function mergePush(
  previous: Status | null,
  push: Push,
  receivedAt: string,
  rate: Status["rate"],
): Status {
  return {
    ...previous,
    ...("sentAt" in push && { sentAt: push.sentAt }),
    ...(push.battery && { battery: { value: push.battery, updatedAt: receivedAt } }),
    ...(push.place && { place: { value: push.place, updatedAt: receivedAt } }),
    receivedAt,
    rate,
  };
}

export function parseStatus(value: unknown): Status {
  if (!isRecord(value) || !isTimestamp(value.receivedAt) || !isRecord(value.rate)) {
    throw new Error("Invalid stored status");
  }
  const { key, requests } = value.rate;
  if (
    typeof key !== "string" ||
    !Array.isArray(requests) ||
    !requests.every((time): time is number => typeof time === "number" && Number.isFinite(time))
  ) {
    throw new Error("Invalid stored rate limit");
  }
  const status = mergePush(null, {}, value.receivedAt, { key, requests });
  for (const field of ["battery", "place"] as const) {
    if (!(field in value)) continue;
    const row = value[field];
    if (!isRecord(row) || !isTimestamp(row.updatedAt)) throw new Error("Invalid stored reading");
    const push = parsePush({ [field]: row.value });
    if (push?.battery) status.battery = { value: push.battery, updatedAt: row.updatedAt };
    else if (push?.place) status.place = { value: push.place, updatedAt: row.updatedAt };
    else throw new Error("Invalid stored reading");
  }
  if (isTimestamp(value.sentAt)) status.sentAt = value.sentAt;
  return status;
}
