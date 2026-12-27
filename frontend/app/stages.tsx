import type { ReactNode } from "react";
import { StageMark, type StageKind } from "./stage-mark";

// The interviews of one application, in two forms: a row of marks, and a timeline with words. The landing
// page's example and the applications page both use them.

export interface TrackStage {
  key: string | number;
  kind: StageKind;
  words: string; // for screen readers, for example "Phone screen, passed"
}

// A longer row than this would run into the next column.
const MOST_MARKS = 6;

export function StageTrack({ stages }: { stages: TrackStage[] }) {
  if (stages.length === 0) return <span className="sr-only">No interviews yet</span>;

  // With too many, the first ones become a number. The latest say most about where it stands.
  const shown = stages.length > MOST_MARKS ? stages.slice(1 - MOST_MARKS) : stages;

  return (
    <span
      role="img"
      aria-label={stages.map((stage) => stage.words).join("; ")}
      className="flex w-fit items-center gap-1.5"
    >
      {shown !== stages && <span className="text-sm leading-3 text-muted">+{stages.length - shown.length}</span>}
      <span className="relative flex gap-1.5">
        <span aria-hidden="true" className="absolute inset-x-1 top-1/2 h-px bg-edge" />
        {shown.map((stage) => (
          <StageMark key={stage.key} kind={stage.kind} />
        ))}
      </span>
    </span>
  );
}

interface TimelineItemProps {
  kind: StageKind;
  title: string;
  result?: string;
  when?: string;
  notes?: string | null;
  actions?: ReactNode; // buttons at the end of the line with the time
  children?: ReactNode; // a question under the item
}

export function TimelineItem({ kind, title, result, when, notes, actions, children }: TimelineItemProps) {
  return (
    <li className="group relative flex gap-3.5 pb-[18px] last:pb-0">
      {/* The line down to the next mark. */}
      <span aria-hidden="true" className="absolute top-2.5 -bottom-2.5 left-[5.5px] w-px bg-edge group-last:hidden" />
      <StageMark kind={kind} className="mt-[5px] size-3" />
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-3">
          <span className="min-w-0 font-medium break-words">{title}</span>
          {result && <span className="text-muted">{result}</span>}
        </div>
        {when && (
          <div className="flex justify-between gap-3">
            <p className="text-sm text-muted">{when}</p>
            {actions}
          </div>
        )}
        {notes && <p className="mt-[3px] text-sm text-pretty break-words whitespace-pre-wrap">{notes}</p>}
        {children}
      </div>
    </li>
  );
}
