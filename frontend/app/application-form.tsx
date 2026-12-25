"use client";

import { useId, useRef, useState, type FormEvent } from "react";
import type { ApplicationStatus, JobApplication } from "@/lib/api";
import { APPLICATION_STATUSES, MAX_NAME_CHARS, type ApplicationInput } from "@/lib/applications-api";
import { buttonClass } from "@/lib/ui";

const fieldClass = "w-full rounded-md border border-zinc-300 bg-transparent p-2 text-sm dark:border-zinc-700";

// The visitor's own calendar date. toISOString() would give the UTC date, which in India is still
// yesterday until 05:30.
export function todayLocal(now: Date = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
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
  const [status, setStatus] = useState<ApplicationStatus>(initial?.status ?? "Wishlist");
  const [dateApplied, setDateApplied] = useState(() => initial?.dateApplied ?? todayLocal());
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlight = useRef(false);

  const complete = company.trim() !== "" && roleTitle.trim() !== "" && dateApplied !== "";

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
    <form
      onSubmit={submit}
      aria-label={title}
      className="space-y-3 rounded-lg border border-zinc-200 p-4 dark:border-zinc-800"
    >
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <label htmlFor={`${id}-company`} className="space-y-1 text-sm font-medium">
          Company
          <input
            id={`${id}-company`}
            value={company}
            maxLength={MAX_NAME_CHARS}
            onChange={(event) => setCompany(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label htmlFor={`${id}-role`} className="space-y-1 text-sm font-medium">
          Role
          <input
            id={`${id}-role`}
            value={roleTitle}
            maxLength={MAX_NAME_CHARS}
            onChange={(event) => setRoleTitle(event.target.value)}
            className={fieldClass}
          />
        </label>
        <label htmlFor={`${id}-status`} className="space-y-1 text-sm font-medium">
          Status
          <select
            id={`${id}-status`}
            value={status}
            onChange={(event) => setStatus(event.target.value as ApplicationStatus)}
            className={fieldClass}
          >
            {APPLICATION_STATUSES.map((option) => (
              <option key={option}>{option}</option>
            ))}
          </select>
        </label>
        <label htmlFor={`${id}-date`} className="space-y-1 text-sm font-medium">
          Date applied
          <input
            id={`${id}-date`}
            type="date"
            value={dateApplied}
            onChange={(event) => setDateApplied(event.target.value)}
            className={fieldClass}
          />
        </label>
      </div>
      <label htmlFor={`${id}-notes`} className="block space-y-1 text-sm font-medium">
        Notes
        <textarea
          id={`${id}-notes`}
          value={notes}
          rows={3}
          onChange={(event) => setNotes(event.target.value)}
          className={fieldClass}
        />
      </label>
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
