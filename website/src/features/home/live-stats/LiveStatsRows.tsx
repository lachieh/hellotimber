import { Spec } from "@hellotimber/ui/layout/SpecSheet";
import { useEffect, useState } from "react";
import type { LiveStats } from "./functions";
import { Weather } from "./Weather";

const number = new Intl.NumberFormat("en-US");

function LocalTime({ timeZone, initialTime }: { timeZone: string; initialTime: string }) {
  const [now, setNow] = useState(initialTime);
  useEffect(() => {
    const tick = () => setNow(new Date().toISOString());
    tick();
    const interval = setInterval(tick, 1000);
    return () => clearInterval(interval);
  }, []);
  const display = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    timeZoneName: "short",
  }).format(new Date(now));
  return <time dateTime={now}>{display}</time>;
}

export function LiveStatsRows({ stats }: { stats: LiveStats }) {
  const { place, timeZone, weather, battery, song, contributions } = stats;
  return (
    <>
      {place && (
        <Spec term="Location">
          {place.value.city}, {place.value.region}
          {weather && <Weather conditions={weather.value} />}
        </Spec>
      )}
      {timeZone && (
        <Spec term="Local time">
          <LocalTime timeZone={timeZone.value} initialTime={timeZone.updatedAt} />
        </Spec>
      )}
      {battery && (
        <Spec term="Battery">
          {battery.value.level}%{battery.value.charging ? " · Charging" : " · Not charging"}
        </Spec>
      )}
      {song && (
        <Spec term={song.value.playing ? "Now playing" : "Last song"}>
          {song.value.track} · {song.value.artist}
        </Spec>
      )}
      {contributions && (
        <Spec term="GitHub contributions">{number.format(contributions.value)}</Spec>
      )}
    </>
  );
}
