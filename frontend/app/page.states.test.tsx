import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "./page";
import { goTo } from "@/lib/go-to";
import { hasSessionHint, setSessionHint } from "@/lib/session-hint";
import { deferred, fakeFetch, json, plainText } from "@/test/support";

vi.mock("@/lib/go-to", () => ({ goTo: vi.fn() }));
beforeEach(() => vi.mocked(goTo).mockClear());

const ME = { userId: "7", email: "jane@example.invalid", displayName: "Jane Example", isAdmin: false };

const signedOut = () => new Response(null, { status: 401 });
const hostLimit = () => plainText(429, "Too Many Requests", { "x-render-routing": "hibernate-rate-limited" });
const alertText = async () => (await screen.findByRole("alert")).textContent ?? "";
const retryButton = () => screen.queryByRole("button", { name: /retry/i });
const landingHeading = () => screen.queryByRole("heading", { name: "Know where every job application stands" });
const googleLink = () => screen.queryByRole("link", { name: "Continue with Google" });
const openDialog = () => userEvent.click(screen.getByRole("button", { name: "Sign in" }));
const firstApplication = () => screen.findByRole("heading", { name: "Add your first application" });

function sleep(ms: number) {
  return new Promise((done) => setTimeout(done, ms));
}

describe("Home: after a failed sign-in", () => {
  const failedText = "Sign-in did not work. Please try again.";
  const arriveWith = (code: string) =>
    window.history.replaceState(null, "", `/?authError=${encodeURIComponent(code)}`);

  afterEach(() => window.history.replaceState(null, "", "/"));

  it.each([
    ["cancelled", "Sign-in was cancelled."],
    ["expired", "That sign-in expired. Please try again."],
    ["failed", failedText],
    ["toString", failedText],
    ["<b>call this number</b>", failedText],
  ])("opens the dialog with its own words for authError=%s and tidies the address", async (code, message) => {
    arriveWith(code);
    fakeFetch({ "GET /api/auth/me": signedOut });
    render(<Home />);

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(window.location.search).toBe("");
    expect(googleLink()).toBeTruthy();
  });

  it("says why only once: the dialog opens without the message the next time", async () => {
    arriveWith("cancelled");
    fakeFetch({ "GET /api/auth/me": signedOut });
    render(<Home />);
    await screen.findByRole("alert");

    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    await openDialog();

    expect(googleLink()).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("opens no dialog on an ordinary visit", async () => {
    const { requests } = fakeFetch({ "GET /api/auth/me": signedOut });
    render(<Home />);
    await waitFor(() => expect(requests).toHaveLength(1));
    await sleep(20);

    expect(landingHeading()).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows no message to someone who is already signed in, and tidies the address", async () => {
    arriveWith("expired");
    fakeFetch({ "GET /api/auth/me": () => json(200, ME), "GET /api/job-applications": () => json(200, []) });
    render(<Home />);

    expect(await firstApplication()).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(window.location.search).toBe("");
  });
});

describe("Home: before the server has answered", () => {
  it("lets a visitor read the landing page at once", () => {
    fakeFetch({ "GET /api/auth/me": () => deferred<Response>().promise });
    render(<Home />);

    expect(landingHeading()).toBeTruthy();
    expect(screen.queryByText("Connecting to the server...")).toBeNull();
  });

  it("shows the short message, and no landing page, to someone who was signed in last time", () => {
    setSessionHint(true);
    fakeFetch({ "GET /api/auth/me": () => deferred<Response>().promise });
    render(<Home />);

    expect(screen.getByRole("status").textContent).toBe("Connecting to the server...");
    expect(landingHeading()).toBeNull();
  });

  it("puts both in the static HTML, marked so that the stylesheet can pick one", () => {
    const page = document.createElement("div");
    page.innerHTML = renderToString(<Home />);

    const visitor = page.querySelector('[data-first-paint="visitor"]');
    const returning = page.querySelector('[data-first-paint="returning"]');
    expect(visitor?.textContent).toContain("Know where every job application stands");
    expect(returning?.querySelector('[role="status"]')?.textContent).toBe("Connecting to the server...");
    // Whatever ignores the stylesheet reads both, and should meet the landing page first.
    expect(page.firstElementChild).toBe(visitor);
  });

  it("holds a sign-in that is started too early, and carries on when the server is ready", async () => {
    const answer = deferred<Response>();
    fakeFetch({ "GET /api/auth/me": () => answer.promise });
    render(<Home />);
    await openDialog();

    await userEvent.click(screen.getByRole("link", { name: "Continue with Google" }));
    expect(screen.getByRole("status").textContent).toContain("You will go on to Google automatically.");
    expect(goTo).not.toHaveBeenCalled();

    answer.resolve(signedOut());
    await waitFor(() => expect(goTo).toHaveBeenCalledExactlyOnceWith("/api/auth/google/login"));
  });

  it("drops the dialog for good when it turns out that they are signed in already", async () => {
    const answer = deferred<Response>();
    fakeFetch({
      "GET /api/auth/me": () => answer.promise,
      "GET /api/job-applications": () => json(200, []),
      "POST /api/auth/logout": () => new Response(null, { status: 204 }),
    });
    render(<Home />);
    await openDialog();
    await userEvent.click(screen.getByRole("link", { name: "Continue with GitHub" }));

    answer.resolve(json(200, ME));

    expect(await firstApplication()).toBeTruthy();
    expect(goTo).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(landingHeading()).toBeTruthy());
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("Home: remembering that someone was signed in here", () => {
  it("remembers after the server has said so, and forgets when they sign out", async () => {
    fakeFetch({
      "GET /api/auth/me": () => json(200, ME),
      "GET /api/job-applications": () => json(200, []),
      "POST /api/auth/logout": () => new Response(null, { status: 204 }),
    });
    render(<Home />);
    expect(await screen.findByText("Jane Example")).toBeTruthy();
    expect(hasSessionHint()).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await waitFor(() => expect(landingHeading()).toBeTruthy());
    expect(hasSessionHint()).toBe(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("forgets, and shows the landing page, when the session has ended", async () => {
    setSessionHint(true);
    fakeFetch({ "GET /api/auth/me": signedOut });
    render(<Home />);

    await waitFor(() => expect(landingHeading()).toBeTruthy());
    expect(hasSessionHint()).toBe(false);
  });

  it("keeps the hint when the server could not answer, because that says nothing about the session", async () => {
    setSessionHint(true);
    fakeFetch({ "GET /api/auth/me": () => plainText(500, "boom") });
    render(<Home />);

    await screen.findByRole("alert");
    expect(hasSessionHint()).toBe(true);
  });
});

describe("Home: when the host is limiting requests", () => {
  it("says so to someone who was signed in, offers no retry and asks only once", async () => {
    setSessionHint(true);
    const { requests } = fakeFetch({ "GET /api/auth/me": hostLimit });
    render(<Home />);

    const text = await alertText();
    expect(screen.getByRole("heading", { name: "The server is busy right now" })).toBeTruthy();
    expect(text).toContain("This app runs on free hosting");
    expect(text).toContain("Please wait a few minutes, then reload this page.");
    expect(retryButton()).toBeNull();
    // A host limit must never look like being signed out.
    expect(landingHeading()).toBeNull();
    expect(screen.queryByRole("button", { name: "Sign in" })).toBeNull();

    await sleep(50);
    expect(requests.filter((request) => request.path === "/api/auth/me")).toHaveLength(1);
  });

  it("tells a visitor only when they want to sign in, and offers no way to try", async () => {
    const { requests } = fakeFetch({ "GET /api/auth/me": hostLimit });
    render(<Home />);
    await waitFor(() => expect(requests).toHaveLength(1));
    await sleep(20);
    expect(landingHeading()).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();

    await openDialog();

    expect(await alertText()).toContain("The server is busy right now.");
    expect(googleLink()).toBeNull();
    await sleep(50);
    expect(requests).toHaveLength(1);
  });

  it("says so when the applications list is limited, with no retry", async () => {
    const { requests } = fakeFetch({
      "GET /api/auth/me": () => json(200, ME),
      "GET /api/job-applications": hostLimit,
    });
    render(<Home />);

    const text = await alertText();
    expect(text).toContain("Could not load your applications.");
    expect(text).toContain("The free host is limiting requests right now.");
    expect(text).toContain("Please wait a few minutes, then reload this page.");
    expect(retryButton()).toBeNull();

    await sleep(50);
    expect(requests.filter((request) => request.path === "/api/job-applications")).toHaveLength(1);
  });
});

describe("Home: failures that are worth retrying keep their Retry button", () => {
  it("recovers from a server error on the sign-in check", async () => {
    setSessionHint(true);
    const { routes, requests } = fakeFetch({
      "GET /api/auth/me": () => plainText(500, "boom"),
      "GET /api/job-applications": () => json(200, []),
    });
    const user = userEvent.setup();
    render(<Home />);

    expect(await alertText()).toContain("Could not check whether you are signed in. The server responded with HTTP 500.");

    routes["GET /api/auth/me"] = () => json(200, ME);
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await screen.findByText("Jane Example")).toBeTruthy();
    expect(requests.filter((request) => request.path === "/api/auth/me")).toHaveLength(2);
  });

  it("shows a clear message when the server cannot be reached at all", async () => {
    setSessionHint(true);
    fakeFetch({
      "GET /api/auth/me": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    render(<Home />);

    expect(await alertText()).toContain("Could not reach the server.");
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("lets a visitor try again from the dialog, without losing the landing page behind it", async () => {
    const { routes, requests } = fakeFetch({ "GET /api/auth/me": () => plainText(500, "boom") });
    render(<Home />);
    await openDialog();
    expect(await alertText()).toBe(
      "Sign-in is not available right now. The server responded with HTTP 500.Try again",
    );

    routes["GET /api/auth/me"] = signedOut;
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(googleLink()).toBeTruthy());
    expect(screen.queryByRole("alert")).toBeNull();
    expect(landingHeading()).toBeTruthy();
    expect(requests).toHaveLength(2);
  });

  it("recovers from a server error on the applications list", async () => {
    const { routes } = fakeFetch({
      "GET /api/auth/me": () => json(200, ME),
      "GET /api/job-applications": () => plainText(500, "boom"),
    });
    const user = userEvent.setup();
    render(<Home />);

    expect(await alertText()).toContain("Could not load your applications. The server responded with HTTP 500.");

    routes["GET /api/job-applications"] = () => json(200, []);
    await user.click(screen.getByRole("button", { name: "Retry" }));

    expect(await firstApplication()).toBeTruthy();
  });
});
