import { afterEach, describe, expect, it, vi } from "vitest";
import { dayToDate, daysBetween, longTime, relativeDay, shortDay, shortTime } from "./dates";

const at = (text: string) => new Date(text);
const NOW = at("2026-12-27T12:00:00");

afterEach(() => vi.unstubAllEnvs());

describe("dayToDate", () => {
  it.each(["America/New_York", "Asia/Kolkata"])("keeps the calendar day in %s", (zone) => {
    vi.stubEnv("TZ", zone);

    expect(dayToDate("2026-01-10").getDate()).toBe(10);
  });
});

describe("daysBetween", () => {
  it("counts calendar days, not periods of 24 hours", () => {
    expect(daysBetween(at("2026-12-27T23:59:00"), at("2026-12-28T00:01:00"))).toBe(1);
    expect(daysBetween(at("2026-12-27T00:01:00"), at("2026-12-27T23:59:00"))).toBe(0);
    expect(daysBetween(at("2026-12-28T08:00:00"), at("2026-12-27T09:00:00"))).toBe(-1);
  });

  it("is right across the days when the clocks change", () => {
    vi.stubEnv("TZ", "Europe/London");

    expect(daysBetween(at("2026-03-28T12:00:00"), at("2026-03-30T12:00:00"))).toBe(2);
    expect(daysBetween(at("2026-10-24T12:00:00"), at("2026-10-26T12:00:00"))).toBe(2);
  });
});

describe("relativeDay", () => {
  it.each([
    ["2026-12-27T23:00:00", "today"],
    ["2026-12-28T00:30:00", "tomorrow"],
    ["2026-12-29T11:30:00", "in 2 days"],
    ["2026-12-26T23:00:00", "yesterday"],
    ["2026-12-15T10:00:00", "12 days ago"],
  ])("calls %s %s", (day, words) => {
    expect(relativeDay(at(day), NOW)).toBe(words);
  });
});

describe("the year", () => {
  it("is left out while the day cannot be mistaken, also just after New Year", () => {
    expect(shortDay(at("2026-11-09T00:00:00"), NOW)).not.toContain("2026");
    expect(shortTime(at("2027-01-07T14:00:00"), NOW)).not.toContain("2027");
    expect(longTime(at("2027-01-07T14:00:00"), NOW)).not.toContain("2027");
  });

  it("is there for a day far away", () => {
    expect(shortDay(at("2025-11-09T00:00:00"), NOW)).toContain("2025");
    expect(shortTime(at("2028-01-07T14:00:00"), NOW)).toContain("2028");
  });
});
