import type { ReactNode } from "react";

// The round marks for the steps of an application, drawn as SVG with colours from globals.css. They are
// always next to a word, or inside something that has a label, so screen readers skip them.

// One step in the life of an application: having applied, or an interview stage. "Booked" is a stage
// with a date and no result yet, and "Pending" is one that has no date either.
export type StageKind = "Applied" | "Passed" | "Failed" | "Cancelled" | "Booked" | "Pending";

const RING = { cx: 6, cy: 6, r: 5.25, strokeWidth: 1.5 };

// Each mark covers the line that joins it to its neighbours, which is why even the open ones are filled.
const STAGE_SHAPES: Record<StageKind, ReactNode> = {
  Applied: <circle {...RING} className="fill-foreground stroke-foreground" />,
  Passed: <circle {...RING} className="fill-success stroke-success" />,
  Failed: (
    <>
      <circle cx="6" cy="6" r="6" className="fill-background" />
      <path d="M2.2 2.2l7.6 7.6M9.8 2.2L2.2 9.8" strokeWidth="2" className="stroke-danger" />
    </>
  ),
  Cancelled: (
    <>
      <circle cx="6" cy="6" r="6" className="fill-background" />
      <path d="M1 6h10" strokeWidth="2" className="stroke-neutral" />
    </>
  ),
  Booked: (
    <>
      <circle {...RING} className="fill-background stroke-accent" />
      <circle cx="6" cy="6" r="2.2" strokeWidth="0" className="fill-accent" />
    </>
  ),
  Pending: <circle {...RING} className="fill-background stroke-neutral" />,
};

export function StageMark({ kind, className = "size-3" }: { kind: StageKind; className?: string }) {
  return (
    <svg viewBox="0 0 12 12" fill="none" aria-hidden="true" className={`relative shrink-0 ${className}`}>
      {STAGE_SHAPES[kind]}
    </svg>
  );
}
