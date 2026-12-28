"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { goTo } from "@/lib/go-to";
import { setSessionHint } from "@/lib/session-hint";
import { largeButton, outlineButton, primaryButton, regularButton } from "@/lib/ui";
import styles from "./sign-in-dialog.module.css";

// What the page knows about the server so far. Sign-in can only start once the server has answered.
export type ServerCheck =
  | { kind: "loading" } // no answer yet: a sleeping server can take up to a minute
  | { kind: "signedOut" } // it answered, and nobody is signed in
  | { kind: "hostBusy" }
  | { kind: "error"; message: string };

const PROVIDERS = [
  { name: "Google", href: "/api/auth/google/login" },
  { name: "GitHub", href: "/api/auth/github/login" },
];

interface SignInDialogProps {
  server: ServerCheck;
  error: string | null; // why the last sign-in did not work
  onRetry: () => void;
  onClose: () => void;
}

// The first sign-in creates the account, so this is the sign-up form as well.
export function SignInDialog({ server, error, onRetry, onClose }: SignInDialogProps) {
  const headingId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [chosen, setChosen] = useState<(typeof PROVIDERS)[number] | null>(null);

  const ready = server.kind === "signedOut";
  const waiting = server.kind === "loading" && chosen !== null;

  // showModal() and not the "open" attribute: only a modal dialog keeps the keyboard inside, closes on
  // Escape and makes the page behind it unreachable. The browser does all three.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // Someone who chose before the server had answered is taken on as soon as it has.
  useEffect(() => {
    if (!ready || !chosen) return;
    setSessionHint(true);
    goTo(chosen.href);
  }, [ready, chosen]);

  function choose(event: MouseEvent, provider: (typeof PROVIDERS)[number]) {
    if (ready) {
      // An ordinary link, so the browser follows it. They will most likely come back signed in, and the
      // hint saves them from seeing the landing page again on the way to their applications.
      setSessionHint(true);
    } else {
      event.preventDefault();
      setChosen(provider);
    }
  }

  // The dimmed page behind belongs to the dialog element, so a click there has the dialog as its target.
  function closeFromOutside(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) event.currentTarget.close();
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={headingId}
      onClose={onClose}
      onClick={closeFromOutside}
      className={styles.dialog}
    >
      <div className="relative px-5 pt-[26px] pb-[30px] md:px-[30px] md:pt-[30px] md:pb-7">
        <h2 id={headingId} className="pr-10 text-2xl leading-[30px] font-semibold tracking-[-0.022em]">
          Sign in to Job Tracker
        </h2>
        <p className="mt-1.5 text-muted">New here? Signing in creates your account.</p>

        {error && (
          <p role="alert" className="mt-3.5 text-danger">
            {error}
          </p>
        )}

        {server.kind === "hostBusy" && (
          <p role="alert" className="mt-4">
            The server is busy right now. This app runs on free hosting, and the host is limiting requests.
            Please wait a few minutes, then reload this page.
          </p>
        )}

        {server.kind === "error" && (
          <div role="alert" className="mt-4 space-y-4">
            <p>Sign-in is not available right now. {server.message}</p>
            <button type="button" onClick={onRetry} className={`${primaryButton} ${regularButton}`}>
              Try again
            </button>
          </div>
        )}

        {(server.kind === "loading" || ready) && (
          <>
            <div className="mt-[22px] grid gap-2.5">
              {PROVIDERS.map((provider) => (
                <a
                  key={provider.name}
                  href={provider.href}
                  onClick={(event) => choose(event, provider)}
                  className={`${outlineButton} ${largeButton}`}
                >
                  {waiting && chosen === provider ? (
                    <>
                      <span aria-hidden="true" className={styles.spinner} />
                      Waiting for the server…
                    </>
                  ) : (
                    `Continue with ${provider.name}`
                  )}
                </a>
              ))}
            </div>
            <p role="status" className="mt-[18px] text-sm leading-[21px] text-pretty text-muted">
              {waiting
                ? `The server is waking up, which can take up to a minute. You will go on to ${chosen.name} automatically.`
                : "Job Tracker gets your name and email address, and never sees your password."}
            </p>
          </>
        )}

        {/* Last in the source, so the keyboard starts on the first way to sign in and not on this. */}
        <button
          type="button"
          aria-label="Close"
          onClick={() => dialogRef.current?.close()}
          className="absolute top-[21px] right-4 grid size-10 cursor-pointer place-items-center rounded-lg hover:bg-hover md:top-[25px] md:right-6"
        >
          <svg viewBox="0 0 16 16" aria-hidden="true" className="size-4 stroke-current stroke-[1.5]" strokeLinecap="round">
            <path d="M4 4l8 8M12 4l-8 8" />
          </svg>
        </button>
      </div>
    </dialog>
  );
}
