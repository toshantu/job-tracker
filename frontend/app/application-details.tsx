"use client";

import type { ReactNode } from "react";
import type { JobApplication } from "@/lib/api";
import { stagesInOrder } from "@/lib/application-view";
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
import { dayToDate, relativeDay, shortDay, shortTime } from "@/lib/dates";
import { outlineButton, smallButton } from "@/lib/ui";
import styles from "./applications/applications.module.css";
import { ConfirmDelete } from "./applications/confirm-delete";
import { stageKind } from "./applications/stage-kind";
import { DocumentForm, StageForm } from "./detail-forms";
import { Icon } from "./icons";
import { TimelineItem } from "./stages";

type Kind = "stage" | "document";

// What is open inside one application's panel.
export type DetailTask =
  | { kind: "add"; of: Kind }
  | { kind: "edit"; of: Kind; id: number }
  | { kind: "delete"; of: Kind; id: number; busy: boolean; error: string | null };

function replaceOrAdd<T extends { id: number }>(items: T[], saved: T): T[] {
  return items.some((item) => item.id === saved.id)
    ? items.map((item) => (item.id === saved.id ? saved : item))
    : [...items, saved];
}

// What can be done with one stage or document.
function ItemActions({
  what,
  name,
  onEdit,
  onDelete,
}: {
  what: Kind;
  name: string;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <span className={styles.itemActions}>
      <button type="button" aria-label={`Edit ${what} ${name}`} onClick={onEdit}>
        Edit
      </button>
      <button type="button" aria-label={`Delete ${what} ${name}`} onClick={onDelete}>
        Delete
      </button>
    </span>
  );
}

function Part({
  title,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  addLabel: string;
  onAdd: (() => void) | null; // null while something else is open
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="mt-8">
      <div className="flex min-h-11 items-center justify-between gap-2 sm:min-h-9">
        <h3 className="text-base leading-[22px] font-semibold">{title}</h3>
        {onAdd && (
          <button type="button" onClick={onAdd} className={`${outlineButton} ${smallButton}`}>
            {addLabel}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

export function ApplicationDetails({
  app,
  now,
  task,
  canStart,
  setTask,
  onChange,
  onSignedOut,
}: {
  app: JobApplication;
  now: Date;
  task: DetailTask | null;
  // False while anything else in the panel is open, so half-typed text cannot be lost.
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
  const actions = (of: Kind, id: number, name: string) =>
    canStart && (
      <ItemActions
        what={of}
        name={name}
        onEdit={() => setTask({ kind: "edit", of, id })}
        onDelete={() => setTask({ kind: "delete", of, id, busy: false, error: null })}
      />
    );
  const question = (of: Kind, id: number) =>
    task?.kind === "delete" &&
    task.of === of &&
    task.id === id && (
      <ConfirmDelete
        question={`Delete this ${of}?`}
        busy={task.busy}
        error={task.error}
        onDelete={() => remove(of, id)}
        onCancel={() => setTask(null)}
      />
    );
  const adding = (of: Kind) => task?.kind === "add" && task.of === of;
  const startAdding = (of: Kind) => (canStart ? () => setTask({ kind: "add", of }) : null);

  const documents = [...app.documents].sort((a, b) => a.id - b.id);
  const applied = dayToDate(app.dateApplied);

  return (
    <>
      <Part title="Interview stages" addLabel="Add stage" onAdd={startAdding("stage")}>
        <ol className="mt-3">
          {app.status === "Wishlist" ? (
            <TimelineItem kind="Pending" title="Not applied yet" />
          ) : (
            <TimelineItem
              kind="Applied"
              title="Applied"
              when={`${shortDay(applied, now)}, ${relativeDay(applied, now)}`}
            />
          )}
          {stagesInOrder(app.interviewStages).map((stage) =>
            editing("stage", stage.id) ? (
              <li key={stage.id} className="pb-[18px]">
                <StageForm initial={stage} onSave={saveStage(stage.id)} onCancel={() => setTask(null)} />
              </li>
            ) : (
              <TimelineItem
                key={stage.id}
                kind={stageKind(stage)}
                title={stage.stageName}
                result={stage.outcome}
                when={describeTime(stage.scheduledAt, now)}
                notes={stage.notes}
                actions={actions("stage", stage.id, stage.stageName)}
              >
                {question("stage", stage.id)}
              </TimelineItem>
            ),
          )}
        </ol>
        {adding("stage") && <StageForm onSave={saveStage()} onCancel={() => setTask(null)} />}
      </Part>

      <Part title="Documents" addLabel="Add document" onAdd={startAdding("document")}>
        {documents.length > 0 && (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {documents.map((doc) =>
              editing("document", doc.id) ? (
                <li key={doc.id} className="pt-1 pb-3">
                  <DocumentForm initial={doc} onSave={saveDocument(doc.id)} onCancel={() => setTask(null)} />
                </li>
              ) : (
                <li key={doc.id} className="relative flex gap-2.5 py-2.5">
                  <Icon name="document" className="mt-[2.5px] size-4 text-muted" />
                  <div className="min-w-0 flex-1">
                    <div className="flex gap-3.5">
                      <span className="min-w-0 flex-1 break-words">{doc.label}</span>
                      <span className="shrink-0 text-muted">{DOCUMENT_TYPES[doc.type]}</span>
                      {actions("document", doc.id, doc.label)}
                    </div>
                    {doc.notes && (
                      <p className="mt-[3px] text-sm text-pretty break-words whitespace-pre-wrap">{doc.notes}</p>
                    )}
                    {question("document", doc.id)}
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
        {adding("document") && <DocumentForm onSave={saveDocument()} onCancel={() => setTask(null)} />}
        <p className="mt-3 text-sm text-pretty text-muted">
          A note of which CV or cover letter you sent. No files are uploaded.
        </p>
      </Part>
    </>
  );
}

function describeTime(scheduledAt: string | null, now: Date): string {
  if (scheduledAt === null) return "Not scheduled";
  const at = new Date(scheduledAt);
  return `${shortTime(at, now)}, ${relativeDay(at, now)}`;
}
