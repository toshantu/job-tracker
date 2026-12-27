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
import { fieldLabel, textField } from "@/lib/ui";
import { FormEnd, NotesField } from "./application-form";
import { useReportUnsaved } from "./applications/unsaved";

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

const blankToNull = (text: string) => (text.trim() === "" ? null : text);

// The frame both forms share: one request at a time, and the typed text stays when saving fails.
function DetailForm({
  title,
  complete,
  changed,
  onSubmit,
  onCancel,
  children,
}: {
  title: string;
  complete: boolean;
  changed: boolean;
  // Resolves to a message to show, or null when there is nothing to report.
  onSubmit: () => Promise<string | null>;
  onCancel: () => void;
  children: ReactNode;
}) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  useReportUnsaved(changed);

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
    <form onSubmit={submit} aria-label={title} className="mt-2 grid gap-3.5 rounded-lg border border-edge p-3.5">
      {children}
      <FormEnd saving={saving} complete={complete} error={error} onCancel={onCancel} />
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
  const sameTime = when === toLocalInput(initial?.scheduledAt ?? null);
  const scheduledAt = () => (initial && sameTime ? initial.scheduledAt : toUtc(when));

  return (
    <DetailForm
      title={initial ? "Edit stage" : "Add stage"}
      complete={stageName.trim() !== "" && notes.length <= MAX_NOTES_CHARS}
      changed={
        stageName !== (initial?.stageName ?? "") ||
        !sameTime ||
        outcome !== (initial?.outcome ?? "Pending") ||
        notes !== (initial?.notes ?? "")
      }
      onSubmit={() =>
        onSave({ stageName: stageName.trim(), scheduledAt: scheduledAt(), outcome, notes: blankToNull(notes) })
      }
      onCancel={onCancel}
    >
      <label htmlFor={`${id}-name`} className={fieldLabel}>
        Stage
        <input
          id={`${id}-name`}
          value={stageName}
          maxLength={MAX_NAME_CHARS}
          placeholder="For example: Phone screen"
          autoComplete="off"
          autoFocus
          onChange={(event) => setStageName(event.target.value)}
          className={textField}
        />
      </label>
      <label htmlFor={`${id}-when`} className={fieldLabel}>
        Date and time
        <input
          id={`${id}-when`}
          type="datetime-local"
          max="9999-12-31T23:59"
          value={when}
          onChange={(event) => setWhen(event.target.value)}
          className={textField}
        />
      </label>
      <label htmlFor={`${id}-outcome`} className={fieldLabel}>
        Outcome
        <select
          id={`${id}-outcome`}
          value={outcome}
          onChange={(event) => setOutcome(event.target.value as InterviewOutcome)}
          className={textField}
        >
          {INTERVIEW_OUTCOMES.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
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
      changed={type !== (initial?.type ?? "Cv") || label !== (initial?.label ?? "") || notes !== (initial?.notes ?? "")}
      onSubmit={() => onSave({ type, label: label.trim(), notes: blankToNull(notes) })}
      onCancel={onCancel}
    >
      <label htmlFor={`${id}-type`} className={fieldLabel}>
        Type
        <select
          id={`${id}-type`}
          value={type}
          onChange={(event) => setType(event.target.value as DocumentType)}
          className={textField}
        >
          {Object.entries(DOCUMENT_TYPES).map(([value, name]) => (
            <option key={value} value={value}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <label htmlFor={`${id}-label`} className={fieldLabel}>
        Label
        <input
          id={`${id}-label`}
          value={label}
          maxLength={MAX_NAME_CHARS}
          placeholder="For example: CV for backend roles"
          autoComplete="off"
          autoFocus
          onChange={(event) => setLabel(event.target.value)}
          className={textField}
        />
      </label>
      <NotesField id={`${id}-notes`} value={notes} onChange={setNotes} />
    </DetailForm>
  );
}
