"use client";

import { useEffect, useState } from "react";
import { fetchJobApplications, isHostBusy, type ApplicationStatus, type JobApplication } from "@/lib/api";
import {
  createApplication,
  deleteApplication,
  updateApplication,
  type ApplicationInput,
  type SaveResult,
} from "@/lib/applications-api";
import { buttonClass } from "@/lib/ui";
import { ApplicationDetails, type DetailTask } from "./application-details";
import { ApplicationForm } from "./application-form";
import { formatDay } from "./detail-forms";

type ListState =
  | { kind: "loading" }
  | { kind: "loaded"; items: JobApplication[] }
  | { kind: "hostBusy" }
  | { kind: "error"; message: string };

// One thing is open at a time, so half-typed text cannot be lost by opening something else.
type Mode =
  | { kind: "browsing" }
  | { kind: "adding" }
  | { kind: "editing"; id: number }
  | { kind: "deleting"; id: number; busy: boolean; error: string | null }
  | { kind: "detail"; id: number; task: DetailTask }; // a stage or document is being worked on

const statusClasses: Record<ApplicationStatus, string> = {
  Wishlist: "bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200",
  Applied: "bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-200",
  Interviewing: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
  Offer: "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200",
  Accepted: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-200",
  Rejected: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-200",
  Withdrawn: "bg-zinc-200 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400",
};

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

// The server's order: newest date first, then newest record.
function sorted(items: JobApplication[]): JobApplication[] {
  return [...items].sort((a, b) => b.dateApplied.localeCompare(a.dateApplied) || b.id - a.id);
}

export function ApplicationsSection({ onSignedOut }: { onSignedOut: () => void }) {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [mode, setMode] = useState<Mode>({ kind: "browsing" });
  const [attempt, setAttempt] = useState(0);
  const [openId, setOpenId] = useState<number | null>(null); // whose stages and documents show

  useEffect(() => {
    const controller = new AbortController();
    fetchJobApplications(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.kind === "ok") setList({ kind: "loaded", items: result.data });
      else if (result.kind === "unauthorized") onSignedOut();
      else if (isHostBusy(result.status)) setList({ kind: "hostBusy" });
      else setList({ kind: "error", message: result.message });
    });
    return () => controller.abort();
  }, [attempt, onSignedOut]);

  function retry() {
    setList({ kind: "loading" });
    setAttempt((n) => n + 1);
  }

  // The list is updated from the server's answer, which saves a second request.
  function change(update: (items: JobApplication[]) => JobApplication[]) {
    setList((current) =>
      current.kind === "loaded" ? { kind: "loaded", items: sorted(update(current.items)) } : current,
    );
  }

  function changeOne(id: number, update: (app: JobApplication) => JobApplication) {
    change((items) => items.map((item) => (item.id === id ? update(item) : item)));
  }

  function finishSave(result: SaveResult<JobApplication>): string | null {
    if (result.kind === "ok") {
      change((items) => [...items.filter((item) => item.id !== result.data.id), result.data]);
      setMode({ kind: "browsing" });
      return null;
    }
    if (result.kind === "unauthorized") {
      onSignedOut();
      return null;
    }
    if (result.kind === "gone") return "That application no longer exists. Reload the page.";
    return result.message;
  }

  const add = async (input: ApplicationInput) => finishSave(await createApplication(input));
  const save = (id: number) => async (input: ApplicationInput) => finishSave(await updateApplication(id, input));

  async function remove(id: number) {
    setMode({ kind: "deleting", id, busy: true, error: null });
    const result = await deleteApplication(id);

    if (result.kind === "unauthorized") onSignedOut();
    else if (result.kind === "error") setMode({ kind: "deleting", id, busy: false, error: result.message });
    else {
      // "gone" means it was already deleted, which is what was asked for.
      change((items) => items.filter((item) => item.id !== id));
      setMode({ kind: "browsing" });
    }
  }

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight">Your applications</h1>
        {list.kind === "loaded" && mode.kind === "browsing" && (
          <button type="button" onClick={() => setMode({ kind: "adding" })} className={buttonClass}>
            Add application
          </button>
        )}
      </div>

      {list.kind === "loading" && (
        <p role="status" className="text-zinc-600 dark:text-zinc-400">
          Loading applications...
        </p>
      )}

      {list.kind === "hostBusy" && (
        <div role="alert">
          <p>
            Could not load your applications. The free host is limiting requests right now. Please wait a
            few minutes, then reload this page.
          </p>
        </div>
      )}

      {list.kind === "error" && (
        <div role="alert" className="space-y-3">
          <p>Could not load your applications. {list.message}</p>
          <button type="button" onClick={retry} className={buttonClass}>
            Retry
          </button>
        </div>
      )}

      {mode.kind === "adding" && (
        <ApplicationForm title="Add application" onSave={add} onCancel={() => setMode({ kind: "browsing" })} />
      )}

      {list.kind === "loaded" && list.items.length === 0 && (
        <p className="text-zinc-600 dark:text-zinc-400">No applications yet.</p>
      )}

      {list.kind === "loaded" && list.items.length > 0 && (
        <ul className="space-y-3">
          {list.items.map((app) => (
            <li key={app.id}>
              {mode.kind === "editing" && mode.id === app.id ? (
                <ApplicationForm
                  title="Edit application"
                  initial={app}
                  onSave={save(app.id)}
                  onCancel={() => setMode({ kind: "browsing" })}
                />
              ) : (
                <div className="space-y-2 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-lg font-semibold">{app.company}</p>
                      <p className="text-zinc-700 dark:text-zinc-300">{app.roleTitle}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${statusClasses[app.status]}`}>
                      {app.status}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-600 dark:text-zinc-400">
                    {app.status === "Wishlist" ? "Not applied yet" : `Applied ${formatDay(app.dateApplied)}`} ·{" "}
                    {plural(app.interviewStages.length, "interview stage")} · {plural(app.documents.length, "document")}
                  </p>
                  {app.notes && <p className="text-sm break-words whitespace-pre-wrap">{app.notes}</p>}

                  {mode.kind === "browsing" && (
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        aria-label={`Edit ${app.company}, ${app.roleTitle}`}
                        onClick={() => setMode({ kind: "editing", id: app.id })}
                        className={buttonClass}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${app.company}, ${app.roleTitle}`}
                        onClick={() => setMode({ kind: "deleting", id: app.id, busy: false, error: null })}
                        className={buttonClass}
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        aria-expanded={openId === app.id}
                        aria-label={`${openId === app.id ? "Hide stages" : "Stages"} and documents for ${app.company}, ${app.roleTitle}`}
                        onClick={() => setOpenId(openId === app.id ? null : app.id)}
                        className={buttonClass}
                      >
                        {openId === app.id ? "Hide stages and documents" : "Stages and documents"}
                      </button>
                    </div>
                  )}

                  {mode.kind === "deleting" && mode.id === app.id && (
                    <div className="space-y-2">
                      <p className="text-sm">
                        Delete this application? Its interview stages and documents are deleted too.
                      </p>
                      <div className="flex gap-3">
                        <button type="button" disabled={mode.busy} onClick={() => remove(app.id)} className={buttonClass}>
                          {mode.busy ? "Deleting..." : "Yes, delete"}
                        </button>
                        <button
                          type="button"
                          disabled={mode.busy}
                          onClick={() => setMode({ kind: "browsing" })}
                          className={buttonClass}
                        >
                          Cancel
                        </button>
                      </div>
                      {mode.error && (
                        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
                          {mode.error}
                        </p>
                      )}
                    </div>
                  )}

                  {openId === app.id && (
                    <ApplicationDetails
                      app={app}
                      task={mode.kind === "detail" && mode.id === app.id ? mode.task : null}
                      canStart={mode.kind === "browsing"}
                      setTask={(task) => setMode(task ? { kind: "detail", id: app.id, task } : { kind: "browsing" })}
                      onChange={(update) => changeOne(app.id, update)}
                      onSignedOut={onSignedOut}
                    />
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
