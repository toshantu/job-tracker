import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SignInDialog, type ServerCheck } from "./sign-in-dialog";
import { goTo } from "@/lib/go-to";
import { hasSessionHint } from "@/lib/session-hint";

vi.mock("@/lib/go-to", () => ({ goTo: vi.fn() }));

const LOADING: ServerCheck = { kind: "loading" };
const READY: ServerCheck = { kind: "signedOut" };

const link = (provider: string) => screen.getByRole("link", { name: `Continue with ${provider}` });
const statusText = () => screen.getByRole("status").textContent;

function dialog(server: ServerCheck, props: { onRetry?: () => void; onClose?: () => void } = {}) {
  const { onRetry = () => undefined, onClose = () => undefined } = props;
  return <SignInDialog server={server} error={null} onRetry={onRetry} onClose={onClose} />;
}

// The addresses of links that the page left to the browser. jsdom cannot follow them, so this also stops
// it from trying.
let followed: (string | null)[] = [];
function onLinkClick(event: MouseEvent) {
  const clicked = (event.target as Element).closest("a");
  if (!clicked || event.defaultPrevented) return;
  followed.push(clicked.getAttribute("href"));
  event.preventDefault();
}

beforeEach(() => {
  followed = [];
  vi.mocked(goTo).mockClear();
  document.addEventListener("click", onLinkClick);
});
afterEach(() => document.removeEventListener("click", onLinkClick));

describe("SignInDialog: when the server is ready", () => {
  it("opens with its own name, says that signing in creates an account, and offers both ways", () => {
    render(dialog(READY));

    expect(screen.getByRole("dialog", { name: "Sign in to Job Tracker" })).toBeTruthy();
    expect(screen.getByText("New here? Signing in creates your account.")).toBeTruthy();
    expect(link("Google").getAttribute("href")).toBe("/api/auth/google/login");
    expect(link("GitHub").getAttribute("href")).toBe("/api/auth/github/login");
  });

  it.each([
    ["Google", "/api/auth/google/login"],
    ["GitHub", "/api/auth/github/login"],
  ])("lets the browser follow the %s link, and expects them back signed in", async (provider, address) => {
    render(dialog(READY));

    await userEvent.click(link(provider));

    expect(followed).toEqual([address]);
    expect(goTo).not.toHaveBeenCalled(); // or they would go twice
    expect(hasSessionHint()).toBe(true);
  });
});

describe("SignInDialog: when the server has not answered yet", () => {
  it("waits, says why, and goes on once by itself", async () => {
    const { rerender } = render(dialog(LOADING));

    await userEvent.click(link("Google"));

    expect(followed).toEqual([]);
    expect(goTo).not.toHaveBeenCalled();
    expect(hasSessionHint()).toBe(false);
    expect(screen.getByRole("link", { name: "Waiting for the server…" })).toBeTruthy();
    expect(statusText()).toBe(
      "The server is waking up, which can take up to a minute. You will go on to Google automatically.",
    );

    rerender(dialog(READY));
    rerender(dialog(READY));

    expect(goTo).toHaveBeenCalledExactlyOnceWith("/api/auth/google/login");
    expect(hasSessionHint()).toBe(true);
  });

  it("goes nowhere by itself when nothing was chosen", () => {
    const { rerender } = render(dialog(LOADING));

    rerender(dialog(READY));

    expect(goTo).not.toHaveBeenCalled();
  });

  it("follows a change of mind", async () => {
    const { rerender } = render(dialog(LOADING));

    await userEvent.click(link("Google"));
    await userEvent.click(link("GitHub"));
    expect(statusText()).toContain("You will go on to GitHub automatically.");
    rerender(dialog(READY));

    expect(goTo).toHaveBeenCalledExactlyOnceWith("/api/auth/github/login");
  });

  it("remembers the choice through a failure and a retry", async () => {
    const onRetry = vi.fn();
    const { rerender } = render(dialog(LOADING, { onRetry }));
    await userEvent.click(link("Google"));

    rerender(dialog({ kind: "error", message: "Could not reach the server." }, { onRetry }));
    expect(screen.getByRole("alert").textContent).toContain("Could not reach the server.");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(onRetry).toHaveBeenCalledOnce();

    rerender(dialog(LOADING, { onRetry }));
    expect(statusText()).toContain("You will go on to Google automatically.");
    rerender(dialog(READY, { onRetry }));

    expect(goTo).toHaveBeenCalledExactlyOnceWith("/api/auth/google/login");
  });
});

describe("SignInDialog: closing", () => {
  it("closes with the cross, and not with a click inside", async () => {
    const onClose = vi.fn();
    render(dialog(READY, { onClose }));

    await userEvent.click(screen.getByText("New here? Signing in creates your account."));
    expect(onClose).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes when the page behind it is clicked", async () => {
    const onClose = vi.fn();
    render(dialog(READY, { onClose }));

    await userEvent.click(screen.getByRole("dialog"));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
