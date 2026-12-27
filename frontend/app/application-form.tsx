"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import type { ApplicationStatus, JobApplication } from "@/lib/api";
import { APPLICATION_STATUSES, MAX_NAME_CHARS, MAX_NOTES_CHARS, type ApplicationInput } from "@/lib/applications-api";
import { fieldLabel, outlineButton, primaryButton, smallButton, textField } from "@/lib/ui";
import { useReportUnsaved } from "./applications/unsaved";

// The visitor's own calendar date. toISOString() would give the UTC date, which in India is still
// yesterday until 05:30.
export function todayLocal(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

const NEW_STATUS: ApplicationStatus = "Wishlist";

// Shared by every form with notes. It says how far over the limit the text is, instead of using
// maxLength, which would silently cut a long paste short.
export function NotesField({ id, value, onChange }: { id: string; value: string; onChange: (value: string) => void }) {
  const over = value.length - MAX_NOTES_CHARS;
  return (
    <div>
      <label htmlFor={id} className={fieldLabel}>
        Notes
        <textarea
          id={id}
          value={value}
          rows={4}
          onChange={(event) => onChange(event.target.value)}
          className={textField}
        />
      </label>
      {over > 0 && (
        <p role="alert" className="mt-1.5 text-sm text-danger">
          Notes can be {MAX_NOTES_CHARS} characters at most. This is {over} over.
        </p>
      )}
    </div>
  );
}

// The buttons under every form, and what went wrong when saving did.
export function FormEnd({
  saving,
  complete,
  error,
  onCancel,
}: {
  saving: boolean;
  complete: boolean;
  error: string | null;
  onCancel: () => void;
}) {
  return (
    <div>
      <div className="flex gap-2.5">
        <button type="submit" disabled={saving || !complete} className={`${primaryButton} ${smallButton}`}>
          {saving ? "Saving..." : "Save"}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className={`${outlineButton} ${smallButton}`}>
          Cancel
        </button>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

export function ApplicationForm({
  title,
  initial,
  onSave,
  onCancel,
}: {
  title: string;
  initial?: JobApplication;
  // Resolves to a message to show, or null when there is nothing to report.
  onSave: (input: ApplicationInput) => Promise<string | null>;
  onCancel: () => void;
}) {
  const id = useId();
  const [company, setCompany] = useState(initial?.company ?? "");
  const [roleTitle, setRoleTitle] = useState(initial?.roleTitle ?? "");
  const [status, setStatus] = useState<ApplicationStatus>(initial?.status ?? NEW_STATUS);
  const [dateApplied, setDateApplied] = useState(() => initial?.dateApplied ?? todayLocal());
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const complete =
    company.trim() !== "" && roleTitle.trim() !== "" && dateApplied !== "" && notes.length <= MAX_NOTES_CHARS;

  useReportUnsaved(
    company !== (initial?.company ?? "") ||
      roleTitle !== (initial?.roleTitle ?? "") ||
      status !== (initial?.status ?? NEW_STATUS) ||
      notes !== (initial?.notes ?? "") ||
      (initial !== undefined && dateApplied !== initial.dateApplied),
  );

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (inFlight.current || !complete) return;

    inFlight.current = true;
    setSaving(true);
    setError(null);
    const message = await onSave({
      company: company.trim(),
      roleTitle: roleTitle.trim(),
      status,
      dateApplied,
      notes: notes.trim() === "" ? null : notes,
    });
    inFlight.current = false;
    setSaving(false);
    setError(message);
  }

  return (
    <form onSubmit={submit} aria-label={title} className="mt-5 grid gap-4.5">
      <label htmlFor={`${id}-company`} className={fieldLabel}>
        Company
        <input
          id={`${id}-company`}
          value={company}
          maxLength={MAX_NAME_CHARS}
          autoComplete="off"
          autoFocus
          onChange={(event) => setCompany(event.target.value)}
          className={textField}
        />
      </label>
      <label htmlFor={`${id}-role`} className={fieldLabel}>
        Role
        <input
          id={`${id}-role`}
          value={roleTitle}
          maxLength={MAX_NAME_CHARS}
          autoComplete="off"
          onChange={(event) => setRoleTitle(event.target.value)}
          className={textField}
        />
      </label>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-3">
        <label htmlFor={`${id}-status`} className={fieldLabel}>
          Status
          <select
            id={`${id}-status`}
            value={status}
            onChange={(event) => setStatus(event.target.value as ApplicationStatus)}
            className={textField}
          >
            {APPLICATION_STATUSES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>
        <label htmlFor={`${id}-date`} className={fieldLabel}>
          Date applied
          <input
            id={`${id}-date`}
            type="date"
            value={dateApplied}
            onChange={(event) => setDateApplied(event.target.value)}
            className={textField}
          />
        </label>
      </div>
      <NotesField id={`${id}-notes`} value={notes} onChange={setNotes} />
      <FormEnd saving={saving} complete={complete} error={error} onCancel={onCancel} />
    </form>
  );
}
