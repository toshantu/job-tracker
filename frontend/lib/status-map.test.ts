import { describe, expect, it } from "vitest";
import { mapCurve, mapShares, WIDE_SIZES } from "./status-map";

const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0);

describe("mapShares", () => {
  it("follows the counts wherever there is room for the names", () => {
    const [offer, interviewing, applied, wishlist, closed] = mapShares([1, 5, 9, 4, 8]);

    expect(applied / interviewing).toBeCloseTo(9 / 5);
    expect(closed / wishlist).toBeCloseTo(8 / 4);
    // One offer in 27 would be too narrow to read, so it gets more than its share.
    expect(offer).toBeGreaterThan(1 / 27);
  });

  it.each([
    [[1, 5, 9, 4, 8]],
    [[0, 0, 1, 0, 0]],
    [[0, 0, 0, 0, 1]],
    [[0, 0, 0, 0, 0]],
    [[1, 0, 400, 0, 1]],
    [[100, 100, 100, 100, 100]],
  ])("always fills the bar, with room for every name: %j", (counts) => {
    const shares = mapShares(counts);

    expect(sum(shares)).toBeCloseTo(1);
    // At the narrowest bar with names, 740px, the shortest name still needs about 78.
    for (const share of shares) expect(share * 740).toBeGreaterThan(77);
  });
});

describe("mapCurve", () => {
  const shares = [0.1, 0.2, 0.3, 0.1, 0.3];

  // The points of the curve: how far along the bar, from 0 to 1, and how far down the list, in percent.
  function points(counts: number[]) {
    const curve = mapCurve(counts, shares, { heading: 40, row: 60, closedRow: 30, gap: 20 });
    return [...curve.matchAll(/([\d.]+) ([\d.]+)%/g)].map((match) => [Number(match[1]), Number(match[2])]);
  }

  it("has each group start and end where it does in the list", () => {
    // Heights: 40 + 60, then 20 + 40 + 60, then 20 + 40 + 2 * 30. Together 340.
    expect(points([0, 1, 1, 0, 2])).toEqual([
      [0.1, 0],
      [0.3, 29.41],
      [0.3, 29.41],
      [0.6, 64.71],
      [0.7, 64.71],
      [1, 100],
    ]);
  });

  it("ends before the empty places at the end of the bar", () => {
    expect(points([1, 0, 0, 0, 0])).toEqual([
      [0, 0],
      [0.1, 100],
    ]);
  });

  it("is a valid easing function even when nothing is listed", () => {
    expect(mapCurve([0, 0, 0, 0, 0], shares, WIDE_SIZES)).toBe("linear");
  });
});
