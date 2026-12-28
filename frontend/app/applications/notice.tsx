import type { ApplicationStatus } from "@/lib/api";
import styles from "./applications.module.css";

// What to say after the status of an application was changed in the list.
export type NoticeContent =
  | { kind: "moved"; id: number; company: string; from: ApplicationStatus; to: ApplicationStatus }
  | { kind: "failed"; id: number; company: string; to: ApplicationStatus; message: string };

interface NoticeProps {
  content: NoticeContent | null;
  onMove: (id: number, status: ApplicationStatus) => void;
  onDismiss: () => void;
}

// The message at the bottom of the screen. Its place is always there, even when it is empty: screen readers
// only announce what changes inside a place they already know.
export function Notice({ content, onMove, onDismiss }: NoticeProps) {
  const button = "h-11 cursor-pointer rounded-md border border-on-primary/35 px-3 font-medium hover:bg-on-primary/15 sm:h-8";

  return (
    <div role="status" className={styles.notice}>
      {content && (
        <div className="flex max-w-xl flex-wrap items-center gap-x-3.5 gap-y-2 rounded-[10px] bg-primary py-2.5 pr-2.5 pl-4 text-[15px] leading-[21px] text-on-primary max-sm:w-full">
          <p className="min-w-0 flex-1 basis-48 wrap-anywhere">
            {content.kind === "moved"
              ? `${content.company} moved to ${content.to}.`
              : `Could not move ${content.company} to ${content.to}. ${content.message}`}
          </p>
          <div className="flex gap-2">
            {content.kind === "moved" ? (
              <button type="button" onClick={() => onMove(content.id, content.from)} className={button}>
                Undo
              </button>
            ) : (
              <button type="button" onClick={() => onMove(content.id, content.to)} className={button}>
                Try again
              </button>
            )}
            <button type="button" onClick={onDismiss} className={button}>
              Dismiss
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
