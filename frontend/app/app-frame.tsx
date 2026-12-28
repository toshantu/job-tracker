"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { logout, type CurrentUser } from "@/lib/api";
import styles from "./app-frame.module.css";
import { Icon, Logo, type IconName } from "./icons";

// The two parts of the app. Each has its own address (/#applications and /#cv-check), so Back, Forward and
// reload work, and the page itself can stay a single static file.
export type View = "applications" | "cv-check";

const LINKS: { view: View; text: string; icon: IconName }[] = [
  { view: "applications", text: "Applications", icon: "applications" },
  { view: "cv-check", text: "CV check", icon: "cvCheck" },
];

function onHashChange(callback: () => void) {
  window.addEventListener("hashchange", callback);
  return () => window.removeEventListener("hashchange", callback);
}

const viewInAddress = (): View => (window.location.hash === "#cv-check" ? "cv-check" : "applications");

export function useView(): View {
  const view = useSyncExternalStore<View>(onHashChange, viewInAddress, () => "applications");

  // Both parts scroll the same window, so each one starts at its top.
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current === view) return;
    shown.current = view;
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [view]);

  return view;
}

// The space around everything on a page of the app. It follows the room there is, see globals.css.
export const appColumn = "mx-auto w-full max-w-[1256px] px-4 wide:px-8 full:px-12";

// Holds a page of the app. When the details of an application are open, it makes room for them on the right.
export function AppFrame({ view, account, children }: { view: View; account?: ReactNode; children: ReactNode }) {
  return (
    <div className={`${styles.frame} flex-1 text-[15px] leading-[21px]`}>
      <header className="@container">
        <div className={`${appColumn} flex h-[58px] items-center gap-6.5 wide:h-17 low:h-[58px]`}>
          <a href="#applications" className="flex items-center gap-2.5 text-base font-semibold">
            <Logo />
            <span className="sm:narrow:sr-only">Job Tracker</span>
          </a>
          <nav aria-label="Main" className="hidden gap-6.5 text-base text-muted sm:flex">
            {LINKS.map((link) => (
              <a
                key={link.view}
                href={`#${link.view}`}
                aria-current={view === link.view ? "page" : undefined}
                className="hover:text-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground"
              >
                {link.text}
              </a>
            ))}
          </nav>
          <div className="ml-auto">{account}</div>
        </div>
      </header>
      {children}
    </div>
  );
}

// On a phone the two parts are at the bottom of the screen, within reach of a thumb. "children" is for the
// one thing people do most in the part they are in.
export function BottomBar({ view, children }: { view: View; children?: ReactNode }) {
  return (
    <div className={`${styles.bottomBar} pointer-events-none fixed inset-x-0 z-20 flex justify-center gap-2.5 px-3.5 sm:hidden`}>
      <nav
        aria-label="Pages"
        className="pointer-events-auto flex gap-0.5 rounded-full bg-popover p-1 shadow-popover"
      >
        {LINKS.map((link) => (
          <a
            key={link.view}
            href={`#${link.view}`}
            aria-current={view === link.view ? "page" : undefined}
            className="flex h-12 min-w-12 items-center justify-center rounded-full px-3.5 text-muted aria-[current=page]:bg-foreground/8 aria-[current=page]:font-medium aria-[current=page]:text-foreground max-[389px]:px-3"
          >
            <Icon name={link.icon} className="size-5" />
            <span className={styles.word}>{link.text}</span>
          </a>
        ))}
      </nav>
      {children}
    </div>
  );
}

// The name in the corner, with Sign out behind it. The browser's own popover opens it, closes it on Escape
// or a click elsewhere, and tells screen readers whether it is open.
export function AccountMenu({ user, onSignedOut }: { user: CurrentUser; onSignedOut: () => void }) {
  const [signingOut, setSigningOut] = useState(false);
  const [failed, setFailed] = useState(false);

  async function signOut() {
    setSigningOut(true);
    setFailed(false);
    if (await logout()) {
      onSignedOut();
    } else {
      setSigningOut(false);
      setFailed(true);
    }
  }

  const name = user.displayName || user.email || `userId ${user.userId}`;

  return (
    <>
      <button
        type="button"
        popoverTarget="account-menu"
        className={`${styles.account} flex h-11 cursor-pointer items-center gap-2.5 text-muted hover:text-foreground`}
      >
        <span className="sr-only">Account of </span>
        <span className="max-w-[24ch] truncate narrow:sr-only">{name}</span>
        <span
          aria-hidden="true"
          className="grid size-8 place-items-center rounded-full bg-selected font-medium text-foreground"
        >
          {[...name][0].toUpperCase()}
        </span>
      </button>
      <div
        id="account-menu"
        popover="auto"
        className={`${styles.menu} min-w-48 rounded-[10px] bg-popover p-1 text-[15px] leading-[21px] text-foreground shadow-popover`}
      >
        {(user.isAdmin || (user.email && user.email !== name)) && (
          <p className="flex items-center gap-2 px-2.5 pt-2 pb-1.5 text-sm text-muted">
            {user.email !== name && user.email}
            {user.isAdmin && <span className="rounded border border-edge px-1.5 text-xs">Admin</span>}
          </p>
        )}
        <button
          type="button"
          onClick={signOut}
          disabled={signingOut}
          className="block min-h-11 w-full cursor-pointer rounded-[7px] px-2.5 text-left hover:bg-hover disabled:cursor-default disabled:opacity-50 sm:min-h-9"
        >
          {signingOut ? "Signing out..." : "Sign out"}
        </button>
        {failed && (
          <p role="alert" className="max-w-64 px-2.5 pt-1 pb-2 text-sm text-danger">
            Sign-out failed. You are still signed in. Please try again.
          </p>
        )}
      </div>
    </>
  );
}
