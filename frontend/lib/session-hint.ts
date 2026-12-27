// Remembers, in this browser only, that someone was signed in here last time, or has just left to sign in.
// It decides what to show while the server is being asked, nothing more: the server alone decides who is
// signed in, from the session cookie, which code on this page cannot read. Nothing personal is stored.
const KEY = "job-tracker:signed-in";

// Browser settings can block storage. Then there is no hint, and everyone starts on the landing page.
export function hasSessionHint(): boolean {
  try {
    return window.localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function setSessionHint(signedIn: boolean): void {
  try {
    if (signedIn) window.localStorage.setItem(KEY, "yes");
    else window.localStorage.removeItem(KEY);
  } catch {
    // Storage is blocked, see above.
  }
}

// layout.tsx puts this in the page's <head>, so it runs before anything is drawn and long before React
// has loaded. It only marks <html>; globals.css does the hiding.
export const SESSION_HINT_SCRIPT = `try{if(localStorage.getItem("${KEY}")!==null)document.documentElement.setAttribute("data-returning","")}catch{}`;
