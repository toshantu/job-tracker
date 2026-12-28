"use client";

import { createContext, useContext, useEffect, useId, useRef } from "react";
import { outlineButton, primaryButton, regularButton } from "@/lib/ui";
import styles from "./applications.module.css";

// Lets the open form tell the page that it holds text nobody has saved. The page asks before it closes one.
export const UnsavedContext = createContext<(unsaved: boolean) => void>(() => undefined);

export function useReportUnsaved(unsaved: boolean) {
  const report = useContext(UnsavedContext);

  useEffect(() => {
    report(unsaved);
    return () => report(false); // the form is gone, saved or not
  }, [report, unsaved]);
}

// Asks before typed text is thrown away. Escape keeps it.
export function UnsavedDialog({ onKeep, onDiscard }: { onKeep: () => void; onDiscard: () => void }) {
  const textId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog ref={dialogRef} aria-labelledby={textId} onClose={onKeep} className={styles.dialog}>
      <p id={textId} className="text-[17px] leading-6 text-pretty">
        You have changes that are not saved. Leaving now loses them.
      </p>
      <div className="mt-5 flex flex-wrap gap-2.5">
        <button type="button" onClick={onKeep} className={`${primaryButton} ${regularButton}`}>
          Keep editing
        </button>
        <button type="button" onClick={onDiscard} className={`${outlineButton} ${regularButton} text-danger`}>
          Discard changes
        </button>
      </div>
    </dialog>
  );
}
