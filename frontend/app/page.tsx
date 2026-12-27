"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { fetchCurrentUser, isHostBusy, type CurrentUser } from "@/lib/api";
import { hasSessionHint, setSessionHint } from "@/lib/session-hint";
import { outlineButton, regularButton } from "@/lib/ui";
import { AccountMenu, AppFrame, BottomBar, useView } from "./app-frame";
import { ApplicationsSection } from "./applications-section";
import { WaitingPage } from "./applications/waiting-page";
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
    return <SignedInView key={auth.user.userId} user={auth.user} onSignedOut={handleSignedOut} />;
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
        <div data-first-paint={returning === null ? "returning" : undefined}>
          <AppFrame view="applications">
            <main>
              <WaitingPage loading={auth.kind === "loading"} message={<ServerStatus server={auth} onRetry={retry} />} />
            </main>
          </AppFrame>
        </div>
      )}
    </>
  );
}

// What someone who was signed in last time is told until the server answers, or when it does not.
function ServerStatus({ server, onRetry }: { server: ServerCheck; onRetry: () => void }) {
  return (
    <>
      {server.kind === "loading" && <ConnectingNotice />}

      {server.kind === "hostBusy" && (
        <div role="alert" className="max-w-[60ch] space-y-1.5">
          <h2 className="text-lg font-semibold">The server is busy right now</h2>
          <p>
            This app runs on free hosting, and the host is limiting requests right now. This is a hosting limit, not a
            problem with your account. Please wait a few minutes, then reload this page.
          </p>
        </div>
      )}

      {server.kind === "error" && (
        <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <p>Could not check whether you are signed in. {server.message}</p>
          <button type="button" onClick={onRetry} className={`${outlineButton} ${regularButton}`}>
            Retry
          </button>
        </div>
      )}
    </>
  );
}

// Holds all signed-in data; unmounting it on sign-out discards that data. Both parts stay loaded while the
// other one is shown, so nothing typed into either of them is lost by looking something up.
function SignedInView({ user, onSignedOut }: { user: CurrentUser; onSignedOut: () => void }) {
  const view = useView();

  return (
    <AppFrame view={view} account={<AccountMenu user={user} onSignedOut={onSignedOut} />}>
      <main>
        <div id="applications" hidden={view !== "applications"}>
          <ApplicationsSection onSignedOut={onSignedOut} />
        </div>
        <div id="cv-check" hidden={view !== "cv-check"}>
          <div className="mx-auto max-w-3xl px-4 pt-6 pb-32 sm:px-6 sm:pt-8 sm:pb-16">
            <KeywordGapAnalyzer onSignedOut={onSignedOut} />
          </div>
          <BottomBar view="cv-check" />
        </div>
      </main>
    </AppFrame>
  );
}
