// How the page writes dates: in the visitor's own time zone and in the style of their browser's language.
// Each function is given "now" instead of looking at the clock itself, so that it can be tested.

const DAY_MS = 86_400_000;

// dateApplied is a calendar day with no time zone. Without "T00:00:00" JavaScript reads it as midnight UTC,
// and a visitor west of Greenwich would see the day before.
export function dayToDate(day: string): Date {
  return new Date(`${day}T00:00:00`);
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

// Calendar days from one date to another. Rounded, because a day has 23 or 25 hours when the clocks change.
export function daysBetween(from: Date, to: Date): number {
  return Math.round((startOfDay(to) - startOfDay(from)) / DAY_MS);
}

// The year is only worth its space when the day could be mistaken for one in another year.
function yearIfFarAway(date: Date, now: Date): Intl.DateTimeFormatOptions {
  return Math.abs(daysBetween(date, now)) > 180 ? { year: "numeric" } : {};
}

// "9 Nov"
export function shortDay(date: Date, now: Date): string {
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", ...yearIfFarAway(date, now) });
}

// "9 November"
export function longDay(date: Date, now: Date): string {
  return date.toLocaleDateString(undefined, { day: "numeric", month: "long", ...yearIfFarAway(date, now) });
}

// "11:30", or "11:30 AM" where people write it that way
export function clock(date: Date): string {
  return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
}

// "Tue"
export function weekday(date: Date): string {
  return date.toLocaleDateString(undefined, { weekday: "short" });
}

// "Tue 29 Dec, 11:30"
export function shortTime(date: Date, now: Date): string {
  const day = date.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...yearIfFarAway(date, now),
  });
  return `${day}, ${clock(date)}`;
}

// "Tuesday 29 December, 11:30"
export function longTime(date: Date, now: Date): string {
  const day = date.toLocaleDateString(undefined, {
    weekday: "long",
    day: "numeric",
    month: "long",
    ...yearIfFarAway(date, now),
  });
  return `${day}, ${clock(date)}`;
}

const relative = new Intl.RelativeTimeFormat("en", { numeric: "auto" });

// "today", "tomorrow", "in 2 days", "12 days ago"
export function relativeDay(date: Date, now: Date): string {
  return relative.format(daysBetween(now, date), "day");
}
