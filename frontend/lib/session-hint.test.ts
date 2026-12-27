import { afterEach, describe, expect, it, vi } from "vitest";
import { SESSION_HINT_SCRIPT, hasSessionHint, setSessionHint } from "./session-hint";

const isMarked = () => document.documentElement.hasAttribute("data-returning");
// The browser runs the script as the page loads. This runs the same text.
const runScript = () => new Function(SESSION_HINT_SCRIPT)();

function blockStorage() {
  vi.stubGlobal("localStorage", {
    getItem: () => {
      throw new DOMException("Blocked", "SecurityError");
    },
    setItem: () => {
      throw new DOMException("Blocked", "SecurityError");
    },
    removeItem: () => {
      throw new DOMException("Blocked", "SecurityError");
    },
    clear: () => undefined,
  });
}

describe("the session hint", () => {
  afterEach(() => document.documentElement.removeAttribute("data-returning"));

  it("is off until it is set, and can be taken back", () => {
    expect(hasSessionHint()).toBe(false);

    setSessionHint(true);
    expect(hasSessionHint()).toBe(true);

    setSessionHint(false);
    expect(hasSessionHint()).toBe(false);
  });

  it("stores nothing about the person", () => {
    setSessionHint(true);

    expect({ ...window.localStorage }).toEqual({ "job-tracker:signed-in": "yes" });
  });

  it("is what the script in the page's head goes by", () => {
    runScript();
    expect(isMarked()).toBe(false);

    setSessionHint(true);
    runScript();
    expect(isMarked()).toBe(true);
  });

  it("counts as off, without an error, when the browser blocks storage", () => {
    blockStorage();

    expect(() => setSessionHint(true)).not.toThrow();
    expect(() => setSessionHint(false)).not.toThrow();
    expect(hasSessionHint()).toBe(false);
    expect(runScript).not.toThrow();
    expect(isMarked()).toBe(false);
  });
});
