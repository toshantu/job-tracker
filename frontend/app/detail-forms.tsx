"use client";

import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { ApplicationDocument, DocumentType, InterviewOutcome, InterviewStage } from "@/lib/api";
import {
  DOCUMENT_TYPES,
  INTERVIEW_OUTCOMES,
  MAX_NAME_CHARS,
  MAX_NOTES_CHARS,
  type DocumentInput,
  type StageInput,
} from "@/lib/applications-api";
import { buttonClass, fieldClass } from "@/lib/ui";
import { NotesField } from "./application-form";

// <input type="datetime-local"> speaks the visitor's local time with no offset, and the API speaks
// UTC. These convert at the edge, so what is stored is UTC and what is shown is local.
export function toUtc(local: string): string | null {
  return local === "" ? null : new Date(local).toISOString();
}

export function toLocalInput(iso: string | null): string {
  if (iso === null) return "";
  const date = new Date(iso);
  const pad = (value: number) => String(value).padStart(2, "0");
  const day = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return `${day}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

// dateApplied is a calendar day with no time zone. Without "T00:00:00" JavaScript reads it as midnight UTC,
// and a visitor west of Greenwich would see the day before.
export function formatDay(day: string): string {
  return new Date(`${day}T00:00:00`).toLocaleDateString(undefined, { dateStyle: "medium" });
}

const blankToNull = (text: string) => (text.trim() === "" ? null : text);

// The frame both forms share: one request at a time, and the typed text stays when saving fails.
function DetailForm({
  title,
  complete,
  onSubmit,
  onCancel,
  children,
}: {
  title: string;
  complete: boolean;
  // Resolves to a message to show, or null when there is nothing to report.
  onSubmit: () => Promise<string | null>;
  onCancel: () => void;
  children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !complete) return;

    inFlight.current = true;
    setSaving(true);
    setError(null);
    const message = await onSubmit();
    inFlight.current = false;
    setSaving(false);
    setError(message);
  }

  return (
    <form
      onSubmit={submit}
      aria-label={title}
      className="space-y-3 rounded-md border border-zinc-200 p-3 dark:border-zinc-800"
    >
      <h4 className="text-sm font-semibold">{title}</h4>
      {children}
      <div className="flex gap-3">
        <button type="submit" disabled={saving || !complete} className={buttonClass}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className={buttonClass}>
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
    </form>
  );
}

export function StageForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: InterviewStage;
  onSave: (input: StageInput) => Promise<string | null>;
  onCancel: () => void;
}) {
  const id = useId();
  const [stageName, setStageName] = useState(initial?.stageName ?? "");
  const [when, setWhen] = useState(() => toLocalInput(initial?.scheduledAt ?? null));
  const [outcome, setOutcome] = useState<InterviewOutcome>(initial?.outcome ?? "Pending");
  const [notes, setNotes] = useState(initial?.notes ?? "");

  // An untouched time goes back exactly as it came.
  const scheduledAt = () =>
    initial && when === toLocalInput(initial.scheduledAt) ? initial.scheduledAt : toUtc(when);

  return (
    <DetailForm
      title={initial ? "Edit stage" : "Add stage"}
      complete={stageName.trim() !== "" && notes.length <= MAX_NOTES_CHARS}
      onSubmit={() =>
        onSave({ stageName: stageName.trim(), scheduledAt: scheduledAt(), outcome, notes: blankToNull(notes) })
      }
      onCancel={onCancel}
    >
      <label htmlFor={`${id}-name`} className="block space-y-1 text-sm font-medium">
        Stage
        <input
          id={`${id}-name`}
          value={stageName}
          maxLength={MAX_NAME_CHARS}
          placeholder="For example: Phone screen"
          onChange={(event) => setStageName(event.target.value)}
          className={fieldClass}
        />
      </label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor={`${id}-when`} className="space-y-1 text-sm font-medium">
          Date and time
          <input
            id={`${id}-when`}
            type="datetime-local"
            max="9999-12-31T23:59"
            value={when}
            onChange={(event) => setWhen(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label htmlFor={`${id}-outcome`} className="space-y-1 text-sm font-medium">
          Outcome
          <select
            id={`${id}-outcome`}
            value={outcome}
            onChange={(event) => setOutcome(event.target.value as InterviewOutcome)}
            className={fieldClass}
          >
            {INTERVIEW_OUTCOMES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>
      </div>
      <NotesField id={`${id}-notes`} value={notes} onChange={setNotes} />
    </DetailForm>
  );
}

export function DocumentForm({
  initial,
  onSave,
  onCancel,
}: {
  initial?: ApplicationDocument;
  onSave: (input: DocumentInput) => Promise<string | null>;
  onCancel: () => void;
}) {
  const id = useId();
  const [type, setType] = useState<DocumentType>(initial?.type ?? "Cv");
  const [label, setLabel] = useState(initial?.label ?? "");
  const [notes, setNotes] = useState(initial?.notes ?? "");

  return (
    <DetailForm
      title={initial ? "Edit document" : "Add document"}
      complete={label.trim() !== "" && notes.length <= MAX_NOTES_CHARS}
      onSubmit={() => onSave({ type, label: label.trim(), notes: blankToNull(notes) })}
      onCancel={onCancel}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor={`${id}-type`} className="space-y-1 text-sm font-medium">
          Type
          <select
            id={`${id}-type`}
            value={type}
            onChange={(event) => setType(event.target.value as DocumentType)}
            className={fieldClass}
          >
            {Object.entries(DOCUMENT_TYPES).map(([value, name]) => (
              <option key={value} value={value}>
                {name}
              </option>
            ))}
          </select>
        </label>
        <label htmlFor={`${id}-label`} className="space-y-1 text-sm font-medium">
          Label
          <input
            id={`${id}-label`}
            value={label}
            maxLength={MAX_NAME_CHARS}
            placeholder="For example: CV for backend roles"
            onChange={(event) => setLabel(event.target.value)}
            className={fieldClass}
          />
        </label>
      </div>
      <NotesField id={`${id}-notes`} value={notes} onChange={setNotes} />
    </DetailForm>
  );
}
