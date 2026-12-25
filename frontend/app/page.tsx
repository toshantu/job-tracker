"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchCurrentUser, isHostBusy, logout, type CurrentUser } from "@/lib/api";
import { buttonClass } from "@/lib/ui";
import { ApplicationsSection } from "./applications-section";
import { ConnectingNotice } from "./connecting-notice";
import { KeywordGapAnalyzer } from "./keyword-gap-analyzer";

type AuthState =
  | { kind: "loading" }
  | { kind: "signedOut"; signInError?: string | null }
  | { kind: "signedIn"; user: CurrentUser }
  | { kind: "hostBusy" }
  | { kind: "error"; message: string };

// The backend sends a failed sign-in to /?authError=<code>. These are the app's own words for the codes.
// The value in the address bar is never shown, because anyone can type anything there. A Map is used so
// that a code such as "toString" finds nothing instead of a built-in object property.
const SIGN_IN_MESSAGES = new Map([
  ["cancelled", "Sign-in was cancelled."],
  ["expired", "That sign-in expired. Please try again."],
]);
const SIGN_IN_FAILED = "Sign-in did not work. Please try again.";

// Reads the code once and removes it from the address bar, so a reload does not repeat the message.
function takeSignInError(): string | null {
  const code = new URLSearchParams(window.location.search).get("authError");
  if (code === null) return null;
  window.history.replaceState(null, "", window.location.pathname);
  return SIGN_IN_MESSAGES.get(code) ?? SIGN_IN_FAILED;
}

export default function Home() {
  const [auth, setAuth] = useState<AuthState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetchCurrentUser(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.kind === "ok") {
        takeSignInError(); // already signed in, so only tidy the address
        setAuth({ kind: "signedIn", user: result.data });
      } else if (result.kind === "unauthorized") {
        setAuth({ kind: "signedOut", signInError: takeSignInError() });
      } else if (isHostBusy(result.status)) setAuth({ kind: "hostBusy" });
      else setAuth({ kind: "error", message: result.message });
    });
    return () => controller.abort();
  }, [attempt]);

  const handleSignedOut = useCallback(() => setAuth({ kind: "signedOut" }), []);

  function retry() {
    setAuth({ kind: "loading" });
    setAttempt((n) => n + 1);
  }

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
      {auth.kind === "loading" && <ConnectingNotice />}

      {auth.kind === "hostBusy" && (
        <div role="alert" className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">The server is busy right now</h1>
          <p>
            This app runs on free hosting, and the host is limiting requests right now. This is a 
            hosting limit, not a problem with your account. Please wait a few minutes, then reload this page.
          </p>
        </div>
      )}

      {auth.kind === "error" && (
        <div role="alert" className="space-y-4">
          <p>Could not check whether you are signed in. {auth.message}</p>
          <button type="button" onClick={retry} className={buttonClass}>
            Retry
          </button>
        </div>
      )}

      {auth.kind === "signedOut" && (
        <div className="space-y-6">
          <h1 className="text-3xl font-semibold tracking-tight">Job Tracker</h1>
          <p className="text-zinc-600 dark:text-zinc-400">
            Sign in to track your job applications, interview stages and documents.
          </p>
          {auth.signInError && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-400">
              {auth.signInError}
            </p>
          )}
          <div className="flex flex-col gap-3 sm:flex-row">
            <a href="/api/auth/google/login" className={buttonClass}>
              Sign in with Google
            </a>
            <a href="/api/auth/github/login" className={buttonClass}>
              Sign in with GitHub
            </a>
          </div>
        </div>
      )}

      {auth.kind === "signedIn" && (
        <SignedInView
          key={auth.user.userId}
          user={auth.user}
          onSignedOut={handleSignedOut}
        />
      )}
    </main>
  );
}

// Holds all signed-in data; unmounting it on sign-out discards that data.
function SignedInView({ user, onSignedOut }: { user: CurrentUser; onSignedOut: () => void }) {
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);

  async function signOut() {
    setSigningOut(true);
    setSignOutFailed(false);
    if (await logout()) {
      onSignedOut();
    } else {
      setSigningOut(false);
      setSignOutFailed(true);
    }
  }

  const name = user.displayName || user.email || `userId ${user.userId}`;

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <span className="text-zinc-600 dark:text-zinc-400">Signed in as</span>
          <span className="font-medium">{name}</span>
          {user.isAdmin && (
            <span className="rounded-full bg-purple-100 px-2 py-0.5 text-xs font-medium text-purple-800 dark:bg-purple-950 dark:text-purple-200">
              Admin
            </span>
          )}
        </div>
        <button type="button" onClick={signOut} disabled={signingOut} className={buttonClass}>
          {signingOut ? "Signing out..." : "Sign out"}
        </button>
      </header>

      {signOutFailed && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          Sign-out failed. You are still signed in. Please try again.
        </p>
      )}

      <ApplicationsSection onSignedOut={onSignedOut} />

      <KeywordGapAnalyzer onSignedOut={onSignedOut} />
    </div>
  );
}
