import { outlineButton, smallButton } from "@/lib/ui";

interface ConfirmDeleteProps {
  question: string;
  busy: boolean;
  error: string | null;
  onDelete: () => void;
  onCancel: () => void;
}

// Deleting cannot be undone, so it always asks first, right where the button was.
export function ConfirmDelete({ question, busy, error, onDelete, onCancel }: ConfirmDeleteProps) {
  return (
    <div className="mt-2 rounded-lg border border-edge p-3.5">
      <p>{question}</p>
      <div className="mt-3 flex gap-2.5">
        <button type="button" disabled={busy} onClick={onDelete} className={`${outlineButton} ${smallButton} text-danger`}>
          {busy ? "Deleting..." : "Yes, delete"}
        </button>
        <button type="button" disabled={busy} onClick={onCancel} className={`${outlineButton} ${smallButton}`}>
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
