"use client";

import { useState } from "react";
import type { ApplicationStatus } from "@/lib/api";
import { StageMark, type StageKind } from "../stage-mark";
import { StatusSelect } from "../status-select";
import { EXAMPLE_JOBS, type ExampleJob, type ExampleStage } from "./example-jobs";

// A small working copy of the tracker, for trying it before signing in. It lives in this component's
// state only: nothing is sent or saved, and a reload starts it again.
export function WorkingExample() {
  const [jobs, setJobs] = useState(EXAMPLE_JOBS);
  const [openId, setOpenId] = useState(EXAMPLE_JOBS[0].id);
  const open = jobs.find((job) => job.id === openId) ?? jobs[0];

  function setStatus(id: number, status: ApplicationStatus) {
    setJobs((current) => current.map((job) => (job.id === id ? { ...job, status } : job)));
  }

  return (
    <div className="grid overflow-hidden rounded-[14px] bg-background text-[15px] leading-[21px] shadow-window md:grid-cols-[minmax(0,1.62fr)_minmax(0,1fr)]">
      <table aria-label="Example applications" className="w-full table-fixed">
        <thead className="hidden border-b border-line text-left text-sm text-muted md:table-header-group">
          <tr>
            <th scope="col" className="w-[48%] py-[11px] pr-3 pl-6 font-normal">
              Company
            </th>
            <th scope="col" className="w-[28%] px-3 font-normal">
              Status
            </th>
            <th scope="col" className="w-[24%] px-3 font-normal">
              Interviews
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {jobs.map((job) => (
            // The button is what the keyboard uses. The whole row takes a click too, as a larger target.
            <tr
              key={job.id}
              onClick={() => setOpenId(job.id)}
              className={`cursor-pointer ${job.id === open.id ? "bg-selected" : "hover:bg-hover"}`}
            >
              <th scope="row" className="py-2 pr-2 pl-4 text-left font-normal md:py-2.5 md:pr-3 md:pl-6">
                <button type="button" aria-pressed={job.id === open.id} className="block w-full cursor-pointer text-left">
                  <span className="block truncate font-medium">{job.company}</span>
                  <span className="block truncate text-sm leading-[19px] text-muted">{job.role}</span>
                </button>
              </th>
              <td className="w-34 px-2 md:w-auto md:px-3">
                <StatusSelect
                  status={job.status}
                  onChange={(status) => setStatus(job.id, status)}
                  label={`Status of ${job.company}`}
                />
              </td>
              <td className="hidden px-3 md:table-cell">
                <StageTrack stages={job.stages} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <JobDetails job={open} />
    </div>
  );
}

function JobDetails({ job }: { job: ExampleJob }) {
  const applied = job.status !== "Wishlist";

  return (
    <div
      aria-live="polite"
      className="border-t border-edge px-4 pt-[18px] pb-[22px] md:min-h-[412px] md:border-t-0 md:border-l md:border-line md:px-[26px] md:pt-[22px] md:pb-[26px]"
    >
      <h2 className="text-[19px] leading-[26px] font-semibold tracking-[-0.01em]">{job.company}</h2>
      <p className="text-muted">{job.role}</p>
      <ol className="mt-5">
        <TimelineItem
          kind={applied ? "Applied" : "Pending"}
          title={applied ? "Applied" : "Not applied yet"}
          when={applied ? (job.applied ?? "Today") : undefined}
        />
        {job.stages.map((stage) => (
          <TimelineItem
            key={stage.name}
            kind={stageKind(stage)}
            title={stage.name}
            result={stage.outcome}
            when={stage.when ?? "Not scheduled"}
            notes={stage.notes}
          />
        ))}
      </ol>
    </div>
  );
}

interface TimelineItemProps {
  kind: StageKind;
  title: string;
  result?: string;
  when?: string;
  notes?: string;
}

function TimelineItem({ kind, title, result, when, notes }: TimelineItemProps) {
  return (
    <li className="group relative flex gap-3.5 pb-[18px] last:pb-0">
      {/* The line down to the next mark. */}
      <span aria-hidden="true" className="absolute top-2.5 -bottom-2.5 left-[5.5px] w-px bg-edge group-last:hidden" />
      <StageMark kind={kind} className="mt-[5px] size-3" />
      <div className="min-w-0 flex-1">
        <div className="flex justify-between gap-3">
          <span className="font-medium">{title}</span>
          {result && <span className="text-muted">{result}</span>}
        </div>
        {when && <p className="text-sm text-muted">{when}</p>}
        {notes && <p className="mt-[3px] text-sm text-pretty">{notes}</p>}
      </div>
    </li>
  );
}

// The interviews of one application in a row: the same marks as in the details, without the words.
function StageTrack({ stages }: { stages: ExampleStage[] }) {
  if (stages.length === 0) return <span className="sr-only">No interviews yet</span>;

  const inWords = stages.map((stage) => `${stage.name}, ${stage.outcome.toLowerCase()}`).join("; ");

  return (
    <span role="img" aria-label={inWords} className="relative flex w-fit gap-1.5">
      <span aria-hidden="true" className="absolute inset-x-1 top-1/2 h-px bg-edge" />
      {stages.map((stage) => (
        <StageMark key={stage.name} kind={stageKind(stage)} />
      ))}
    </span>
  );
}

function stageKind({ outcome, when }: ExampleStage): StageKind {
  return outcome === "Pending" && when !== null ? "Booked" : outcome;
}
