"use client";

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import type { ApplicationStatus, JobApplication } from "@/lib/api";
import type { ApplicationInput } from "@/lib/applications-api";
import { dangerButton, outlineButton, quietButton, smallButton } from "@/lib/ui";
import { ApplicationDetails, type DetailTask } from "../application-details";
import { ApplicationForm } from "../application-form";
import { Icon } from "../icons";
import { StatusSelect } from "../status-select";
import styles from "./applications.module.css";
import { ConfirmDelete } from "./confirm-delete";

interface PanelProps {
  title: string;
  slideIn: boolean; // false when it takes the place of another one, which was already there
  action?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

// The place at the right edge where one application is shown, or a new one is typed in. On a phone it fills
// the screen.
function Panel({ title, slideIn, action, onClose, children }: PanelProps) {
  const panelRef = useRef<HTMLElement>(null);

  // The keyboard and screen readers go where the eyes go. A form has already put them in its first field.
  useEffect(() => {
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
  }, []);

  // A button that was pressed can be gone afterwards. Then they carry on from the panel, and not from the top
  // of the page.
  useEffect(() => {
    if (document.activeElement === document.body) panelRef.current?.focus({ preventScroll: true });
  });

  function closeOnEscape(event: KeyboardEvent) {
    // In an open list or calendar, Escape closes only that.
    const inList = event.target instanceof Element && event.target.closest("select, input[type^='date']");
    if (event.key === "Escape" && !inList) onClose();
  }

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      aria-label={title}
      data-details=""
      onKeyDown={closeOnEscape}
      className={`${styles.panel} ${slideIn ? styles.slideIn : ""}`}
    >
      <div className={styles.panelBar}>
        <span aria-hidden="true" className={styles.panelName}>
          {title}
        </span>
        {action}
        <button type="button" aria-label="Close" onClick={onClose} className={`${quietButton} ${smallButton} w-11 sm:w-9`}>
          <Icon name="close" />
        </button>
      </div>
      <div className="px-4 pt-1 pb-12 sm:px-7">{children}</div>
    </aside>
  );
}

const panelTitle = "text-[28px] leading-[33px] font-semibold tracking-[-0.026em] text-balance break-words";

export function NewApplicationPanel({
  slideIn,
  onSave,
  onCancel,
  onClose,
}: {
  slideIn: boolean;
  onSave: (input: ApplicationInput) => Promise<string | null>;
  onCancel: () => void; // throws the text away, so nobody has to ask about it
  onClose: () => void;
}) {
  return (
    <Panel title="Add application" slideIn={slideIn} onClose={onClose}>
      <h2 className={panelTitle}>Add application</h2>
      <ApplicationForm title="Add application" onSave={onSave} onCancel={onCancel} />
    </Panel>
  );
}

// What is being done to the application that is open. One thing at a time, so that half-typed text cannot be
// lost by starting something else.
type Task =
  | { kind: "editing" }
  | { kind: "deleting"; busy: boolean; error: string | null }
  | { kind: "detail"; task: DetailTask }; // a stage or a document is being worked on

interface ApplicationPanelProps {
  application: JobApplication;
  now: Date;
  slideIn: boolean;
  onMove: (status: ApplicationStatus) => void;
  // These two resolve to a message to show, or null when there is nothing to report.
  onSave: (input: ApplicationInput) => Promise<string | null>;
  onDelete: () => Promise<string | null>;
  onChange: (update: (application: JobApplication) => JobApplication) => void;
  onSignedOut: () => void;
  onClose: () => void;
}

export function ApplicationPanel(props: ApplicationPanelProps) {
  const { application, slideIn, onSave, onClose } = props;
  const [task, setTask] = useState<Task | null>(null);

  async function save(input: ApplicationInput) {
    const message = await onSave(input);
    if (message === null) setTask(null);
    return message;
  }

  return (
    <Panel
      title={application.company}
      slideIn={slideIn}
      onClose={onClose}
      action={
        task === null && (
          <button
            type="button"
            onClick={() => setTask({ kind: "editing" })}
            className={`${outlineButton} ${smallButton}`}
          >
            Edit
          </button>
        )
      }
    >
      <h2 className={panelTitle}>{application.company}</h2>
      {task?.kind === "editing" ? (
        <ApplicationForm title="Edit application" initial={application} onSave={save} onCancel={() => setTask(null)} />
      ) : (
        <ApplicationView {...props} task={task} setTask={setTask} />
      )}
    </Panel>
  );
}

function ApplicationView({
  application,
  now,
  task,
  setTask,
  onMove,
  onDelete,
  onChange,
  onSignedOut,
}: ApplicationPanelProps & { task: Task | null; setTask: (task: Task | null) => void }) {
  async function remove() {
    setTask({ kind: "deleting", busy: true, error: null });
    const message = await onDelete();
    if (message !== null) setTask({ kind: "deleting", busy: false, error: message });
  }

  return (
    <>
      <p className="mt-2.5 text-base leading-[23px] break-words text-muted">{application.roleTitle}</p>
      <div className="mt-3">
        <StatusSelect status={application.status} onChange={onMove} label="Status" />
      </div>
      {application.notes && (
        <p className="mt-3 text-pretty break-words whitespace-pre-wrap">{application.notes}</p>
      )}

      <ApplicationDetails
        app={application}
        now={now}
        task={task?.kind === "detail" ? task.task : null}
        canStart={task === null}
        setTask={(next) => setTask(next && { kind: "detail", task: next })}
        onChange={onChange}
        onSignedOut={onSignedOut}
      />

      <div className="mt-8">
        {task === null && (
          <button
            type="button"
            onClick={() => setTask({ kind: "deleting", busy: false, error: null })}
            className={`${dangerButton} ${smallButton} -ml-3`}
          >
            Delete application
          </button>
        )}
        {task?.kind === "deleting" && (
          <ConfirmDelete
            question="Delete this application? Its interview stages and documents are deleted too."
            busy={task.busy}
            error={task.error}
            onDelete={remove}
            onCancel={() => setTask(null)}
          />
        )}
      </div>
    </>
  );
}
