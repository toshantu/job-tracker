"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { fetchCurrentUser, isHostBusy, logout, type CurrentUser } from "@/lib/api";
import { hasSessionHint, setSessionHint } from "@/lib/session-hint";
import { buttonClass } from "@/lib/ui";
import { ApplicationsSection } from "./applications-section";
import { ConnectingNotice } from "./connecting-notice";
import { KeywordGapAnalyzer } from "./keyword-gap-analyzer";
import { LandingPage } from "./landing/landing-page";
import { SignInDialog, type ServerCheck } from "./landing/sign-in-dialog";

type AuthState = ServerCheck | { kind: "signedIn"; user: CurrentUser };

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

// The hint only changes together with the state below, which redraws the page anyway.
const neverChangesAlone = () => () => {};

// Was someone signed in here last time? The static HTML cannot know, so the answer is null until React
// has taken over in the browser.
function useSessionHint(): boolean | null {
  return useSyncExternalStore<boolean | null>(neverChangesAlone, hasSessionHint, () => null);
}

const appPage = "mx-auto w-full max-w-3xl flex-1 px-6 py-12";

export default function Home() {
  const [auth, setAuth] = useState<AuthState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  // The sign-in dialog: null while it is closed. A failed sign-in opens it with the reason.
  const [dialog, setDialog] = useState<{ error: string | null } | null>(null);
  const returning = useSessionHint();

  useEffect(() => {
    const controller = new AbortController();
    fetchCurrentUser(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.kind === "ok") {
        takeSignInError(); // already signed in, so only tidy the address
        setSessionHint(true);
        setDialog(null);
        setAuth({ kind: "signedIn", user: result.data });
      } else if (result.kind === "unauthorized") {
        const signInError = takeSignInError();
        setSessionHint(false);
        if (signInError) setDialog({ error: signInError });
        setAuth({ kind: "signedOut" });
      } else if (isHostBusy(result.status)) setAuth({ kind: "hostBusy" });
      else setAuth({ kind: "error", message: result.message });
    });
    return () => controller.abort();
  }, [attempt]);

  const handleSignedOut = useCallback(() => {
    setSessionHint(false);
    window.scrollTo({ top: 0, behavior: "instant" }); // the landing page starts at its top
    setAuth({ kind: "signedOut" });
  }, []);

  function retry() {
    setAuth({ kind: "loading" });
    setAttempt((n) => n + 1);
  }

  if (auth.kind === "signedIn") {
    return (
      <main className={appPage}>
        <SignedInView key={auth.user.userId} user={auth.user} onSignedOut={handleSignedOut} />
      </main>
    );
  }

  // Until the server says who this is, the hint decides. A visitor can read the landing page meanwhile,
  // and hears about a server problem only if they try to sign in. Someone who was signed in here last time
  // is waiting for their applications, so they see how that is going instead. While the hint is still
  // null both are in the HTML, and globals.css shows one of them. The landing page comes first there, for
  // anything that reads the page without its styles, such as a search engine.
  const answered = auth.kind === "signedOut";

  return (
    <>
      {(answered || !returning) && (
        <div data-first-paint={returning === null ? "visitor" : undefined}>
          <LandingPage onSignIn={() => setDialog({ error: null })} />
          {dialog && (
            <SignInDialog server={auth} error={dialog.error} onRetry={retry} onClose={() => setDialog(null)} />
          )}
        </div>
      )}

      {!answered && returning !== false && (
        <main className={appPage} data-first-paint={returning === null ? "returning" : undefined}>
          <ServerStatus server={auth} onRetry={retry} />
        </main>
      )}
    </>
  );
}

// What someone who was signed in last time sees until the server answers, or when it does not.
function ServerStatus({ server, onRetry }: { server: ServerCheck; onRetry: () => void }) {
  return (
    <>
      {server.kind === "loading" && <ConnectingNotice />}

      {server.kind === "hostBusy" && (
        <div role="alert" className="space-y-2">
          <h1 className="text-2xl font-semibold tracking-tight">The server is busy right now</h1>
          <p>
            This app runs on free hosting, and the host is limiting requests right now. This is a hosting limit, not a
            problem with your account. Please wait a few minutes, then reload this page.
          </p>
        </div>
      )}

      {server.kind === "error" && (
        <div role="alert" className="space-y-4">
          <p>Could not check whether you are signed in. {server.message}</p>
          <button type="button" onClick={onRetry} className={buttonClass}>
            Retry
          </button>
        </div>
      )}
    </>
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
