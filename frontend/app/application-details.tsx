"use client";

import type { InterviewStage, JobApplication } from "@/lib/api";
import {
  createDocument,
  createStage,
  deleteDocument,
  deleteStage,
  DOCUMENT_TYPES,
  updateDocument,
  updateStage,
  type DocumentInput,
  type SaveResult,
  type StageInput,
} from "@/lib/applications-api";
import { buttonClass } from "@/lib/ui";
import { DocumentForm, formatWhen, StageForm } from "./detail-forms";

type Kind = "stage" | "document";

// What is open inside one application's panel.
export type DetailTask =
  | { kind: "add"; of: Kind }
  | { kind: "edit"; of: Kind; id: number }
  | { kind: "delete"; of: Kind; id: number; busy: boolean; error: string | null };

// Soonest first, and stages without a time last.
function byTime(a: InterviewStage, b: InterviewStage): number {
  const time = (stage: InterviewStage) => (stage.scheduledAt === null ? Infinity : Date.parse(stage.scheduledAt));
  return time(a) - time(b) || a.id - b.id;
}

function replaceOrAdd<T extends { id: number }>(items: T[], saved: T): T[] {
  return items.some((item) => item.id === saved.id)
    ? items.map((item) => (item.id === saved.id ? saved : item))
    : [...items, saved];
}

function ItemRow({
  what,
  name,
  meta,
  notes,
  canStart,
  confirm,
  onEdit,
  onAskDelete,
  onDelete,
  onCancel,
}: {
  what: Kind;
  name: string;
  meta: string;
  notes: string | null;
  canStart: boolean;
  confirm: { busy: boolean; error: string | null } | null;
  onEdit: () => void;
  onAskDelete: () => void;
  onDelete: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="space-y-2 rounded-md border border-zinc-200 p-3 dark:border-zinc-800">
      <div>
        <p className="text-sm font-medium break-words">{name}</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">{meta}</p>
      </div>
      {notes && <p className="text-sm break-words whitespace-pre-wrap">{notes}</p>}

      {canStart && (
        <div className="flex gap-3">
          <button type="button" aria-label={`Edit ${what} ${name}`} onClick={onEdit} className={buttonClass}>
            Edit
          </button>
          <button type="button" aria-label={`Delete ${what} ${name}`} onClick={onAskDelete} className={buttonClass}>
            Delete
          </button>
        </div>
      )}

      {confirm && (
        <div className="space-y-2">
          <p className="text-sm">Delete this {what}?</p>
          <div className="flex gap-3">
            <button type="button" disabled={confirm.busy} onClick={onDelete} className={buttonClass}>
              {confirm.busy ? "Deleting..." : "Yes, delete"}
            </button>
            <button type="button" disabled={confirm.busy} onClick={onCancel} className={buttonClass}>
              Cancel
            </button>
          </div>
          {confirm.error && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {confirm.error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export function ApplicationDetails({
  app,
  task,
  canStart,
  setTask,
  onChange,
  onSignedOut,
}: {
  app: JobApplication;
  task: DetailTask | null;
  // False while anything else on the page is open, so half-typed text cannot be lost.
  canStart: boolean;
  setTask: (task: DetailTask | null) => void;
  onChange: (update: (app: JobApplication) => JobApplication) => void;
  onSignedOut: () => void;
}) {
  function finishSave<T>(result: SaveResult<T>, gone: string, apply: (saved: T) => void): string | null {
    if (result.kind === "ok") {
      apply(result.data);
      setTask(null);
      return null;
    }
    if (result.kind === "unauthorized") {
      onSignedOut();
      return null;
    }
    if (result.kind === "gone") return `That ${gone} no longer exists. Reload the page.`;
    return result.message;
  }

  const saveStage = (id?: number) => async (input: StageInput) =>
    finishSave(
      id === undefined ? await createStage(app.id, input) : await updateStage(app.id, id, input),
      id === undefined ? "application" : "stage",
      (saved) => onChange((a) => ({ ...a, interviewStages: replaceOrAdd(a.interviewStages, saved) })),
    );

  const saveDocument = (id?: number) => async (input: DocumentInput) =>
    finishSave(
      id === undefined ? await createDocument(app.id, input) : await updateDocument(app.id, id, input),
      id === undefined ? "application" : "document",
      (saved) => onChange((a) => ({ ...a, documents: replaceOrAdd(a.documents, saved) })),
    );

  async function remove(of: Kind, id: number) {
    setTask({ kind: "delete", of, id, busy: true, error: null });
    const result = of === "stage" ? await deleteStage(app.id, id) : await deleteDocument(app.id, id);

    if (result.kind === "unauthorized") onSignedOut();
    else if (result.kind === "error") setTask({ kind: "delete", of, id, busy: false, error: result.message });
    else {
      // "gone" means it was already deleted, which is what was asked for.
      onChange((a) =>
        of === "stage"
          ? { ...a, interviewStages: a.interviewStages.filter((item) => item.id !== id) }
          : { ...a, documents: a.documents.filter((item) => item.id !== id) },
      );
      setTask(null);
    }
  }

  const editing = (of: Kind, id: number) => task?.kind === "edit" && task.of === of && task.id === id;
  const confirming = (of: Kind, id: number) =>
    task?.kind === "delete" && task.of === of && task.id === id ? task : null;
  const rowActions = (of: Kind, id: number) => ({
    what: of,
    canStart,
    confirm: confirming(of, id),
    onEdit: () => setTask({ kind: "edit", of, id }),
    onAskDelete: () => setTask({ kind: "delete", of, id, busy: false, error: null }),
    onDelete: () => remove(of, id),
    onCancel: () => setTask(null),
  });

  const stages = [...app.interviewStages].sort(byTime);
  const documents = [...app.documents].sort((a, b) => a.id - b.id);

  return (
    <div className="space-y-4 border-t border-zinc-200 pt-3 dark:border-zinc-800">
      <section aria-label="Interview stages" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Interview stages</h3>
          {canStart && (
            <button type="button" onClick={() => setTask({ kind: "add", of: "stage" })} className={buttonClass}>
              Add stage
            </button>
          )}
        </div>
        {stages.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">No stages yet.</p>}
        {stages.length > 0 && (
          <ul className="space-y-2">
            {stages.map((stage) => (
              <li key={stage.id}>
                {editing("stage", stage.id) ? (
                  <StageForm initial={stage} onSave={saveStage(stage.id)} onCancel={() => setTask(null)} />
                ) : (
                  <ItemRow
                    name={stage.stageName}
                    meta={`${stage.scheduledAt ? formatWhen(stage.scheduledAt) : "Not scheduled"} · ${stage.outcome}`}
                    notes={stage.notes}
                    {...rowActions("stage", stage.id)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {task?.kind === "add" && task.of === "stage" && (
          <StageForm onSave={saveStage()} onCancel={() => setTask(null)} />
        )}
      </section>

      <section aria-label="Documents" className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Documents</h3>
          {canStart && (
            <button type="button" onClick={() => setTask({ kind: "add", of: "document" })} className={buttonClass}>
              Add document
            </button>
          )}
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          A note of which CV or cover letter you sent. No files are uploaded.
        </p>
        {documents.length === 0 && <p className="text-sm text-zinc-600 dark:text-zinc-400">No documents yet.</p>}
        {documents.length > 0 && (
          <ul className="space-y-2">
            {documents.map((doc) => (
              <li key={doc.id}>
                {editing("document", doc.id) ? (
                  <DocumentForm initial={doc} onSave={saveDocument(doc.id)} onCancel={() => setTask(null)} />
                ) : (
                  <ItemRow
                    name={doc.label}
                    meta={DOCUMENT_TYPES[doc.type]}
                    notes={doc.notes}
                    {...rowActions("document", doc.id)}
                  />
                )}
              </li>
            ))}
          </ul>
        )}
        {task?.kind === "add" && task.of === "document" && (
          <DocumentForm onSave={saveDocument()} onCancel={() => setTask(null)} />
        )}
      </section>
    </div>
  );
}
