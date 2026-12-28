import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach, vi, type MockInstance } from "vitest";

// jsdom, the stand-in for a browser that the tests run in, leaves out a few things the pages use. These
// versions do just enough: a dialog opens, closes and says that it has closed, and scrolling does nothing.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true;
};
HTMLDialogElement.prototype.close = function () {
  if (!this.open) return;
  this.open = false;
  this.dispatchEvent(new Event("close"));
};
window.scrollTo = () => undefined;
Element.prototype.scrollIntoView = () => undefined;

// A console.error means something is wrong in the code under test (an act() warning, a bad prop,
// a missing key). It fails the test instead of scrolling past.
let consoleError: MockInstance<typeof console.error>;

beforeEach(() => {
  consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.localStorage.clear();

  const calls = consoleError.mock.calls;
  consoleError.mockRestore();

  if (calls.length > 0) {
    throw new Error(
      `console.error was called ${calls.length} time(s). First call: ${String(calls[0][0]).slice(0, 300)}`,
    );
  }
});
