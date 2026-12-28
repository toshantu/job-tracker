import { GROUP_NAMES, type GroupName } from "@/lib/application-view";

// The bar above the list is a map of it: one part for each status, about as long as its share of the list,
// and a lit stretch that shows which part of the list is on screen. The browser moves the lit stretch while
// the page scrolls, without any JavaScript. All it needs is the curve worked out here.

// The heights the curve is worked out from. The stylesheet gets them from here too, so they cannot differ.
export interface ListSizes {
  heading: number;
  row: number;
  closedRow: number;
  gap: number; // above every group but the first
}

export const WIDE_SIZES: ListSizes = { heading: 46, row: 60, closedRow: 48, gap: 26 };
export const NARROW_SIZES: ListSizes = { heading: 46, row: 92, closedRow: 68, gap: 22 };

// The bar at its narrowest that still shows names, and how wide each name is there, in pixels.
const NARROWEST_BAR = 740;
const NAME_WIDTHS: Record<GroupName, number> = { Offer: 37, Interviewing: 84, Applied: 53, Wishlist: 56, Closed: 48 };
const MARK_AND_GAPS = 32;
const DIGIT = 9;

// How much of the bar each status gets: its share of all applications, but never less than its name needs.
export function mapShares(counts: number[]): number[] {
  const needs = counts.map(
    (count, i) => (NAME_WIDTHS[GROUP_NAMES[i]] + MARK_AND_GAPS + DIGIT * String(count).length) / NARROWEST_BAR,
  );
  const shares = counts.map(() => 0);
  const open = new Set(counts.keys());

  // Giving one status the room its name needs leaves less for the others, so look again after each one.
  for (;;) {
    const room = 1 - shares.reduce((sum, share) => sum + share, 0);
    const total = [...open].reduce((sum, i) => sum + counts[i], 0);
    const fair = (i: number) => (total === 0 ? room / open.size : (room * counts[i]) / total);
    const tight = [...open].find((i) => fair(i) < needs[i]);

    if (tight === undefined || open.size === 1) {
      for (const i of open) shares[i] = fair(i);
      return shares;
    }
    shares[tight] = needs[tight];
    open.delete(tight);
  }
}

// Turns "how far down the list" into "how far along the bar". They are not the same thing: a group's part of
// the bar is not exactly as long as the group is tall, and an empty status has room on the bar but no rows.
// The result is a CSS easing function, with a point for the start and the end of each group.
export function mapCurve(counts: number[], shares: number[], sizes: ListSizes): string {
  const first = counts.findIndex((count) => count > 0);
  if (first === -1) return "linear";

  const heights = counts.map((count, i) => {
    if (count === 0) return 0;
    const row = GROUP_NAMES[i] === "Closed" ? sizes.closedRow : sizes.row;
    return (i === first ? 0 : sizes.gap) + sizes.heading + count * row;
  });
  const listHeight = heights.reduce((sum, height) => sum + height, 0);
  const point = (along: number, down: number) => `${along.toFixed(4)} ${((100 * down) / listHeight).toFixed(2)}%`;

  const points: string[] = [];
  let along = 0;
  let down = 0;
  counts.forEach((count, i) => {
    if (count > 0) points.push(point(along, down), point(along + shares[i], down + heights[i]));
    along += shares[i];
    down += heights[i];
  });
  return `linear(${points.join(", ")})`;
}
