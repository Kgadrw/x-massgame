const TZ = "Africa/Kigali";

export function getKigaliNow(): Date {
  return new Date(
    new Date().toLocaleString("en-US", { timeZone: TZ }),
  );
}

/** YYYY-MM-DD in Africa/Kigali */
export function getKigaliDateString(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export function getKigaliDayProgress(date: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: TZ,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  return (hour * 60 + minute) / (24 * 60);
}

export function minutesUntilKigaliMidnight(date: Date = new Date()): number {
  return Math.max(1, Math.round((1 - getKigaliDayProgress(date)) * 24 * 60));
}
