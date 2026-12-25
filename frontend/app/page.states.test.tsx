import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import Home from "./page";
import { deferred, fakeFetch, json, plainText } from "@/test/support";

const ME = { userId: "7", email: "jane@example.invalid", displayName: "Jane Example", isAdmin: false };

const hostLimit = () => plainText(429, "Too Many Requests", { "x-render-routing": "hibernate-rate-limited" });
const alertText = async () => (await screen.findByRole("alert")).textContent ?? "";
const retryButton = () => screen.queryByRole("button", { name: /retry/i });

function sleep(ms: number) {
  return new Promise((done) => setTimeout(done, ms));
}

describe("Home: after a failed sign-in", () => {
  const signedOut = { "GET /api/auth/me": () => new Response(null, { status: 401 }) };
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
  ])("shows its own words for authError=%s and tidies the address", async (code, message) => {
    arriveWith(code);
    fakeFetch(signedOut);
    render(<Home />);

    expect((await screen.findByRole("alert")).textContent).toBe(message);
    expect(window.location.search).toBe("");
    expect(screen.getByRole("link", { name: "Sign in with Google" })).toBeTruthy();
  });

  it("shows no message on an ordinary visit", async () => {
    fakeFetch(signedOut);
    render(<Home />);

    expect(await screen.findByRole("link", { name: "Sign in with Google" })).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows no message to someone who is already signed in, and tidies the address", async () => {
    arriveWith("expired");
    fakeFetch({ "GET /api/auth/me": () => json(200, ME), "GET /api/job-applications": () => json(200, []) });
    render(<Home />);

    expect(await screen.findByText("No applications yet.")).toBeTruthy();
    expect(screen.queryByRole("alert")).toBeNull();
    expect(window.location.search).toBe("");
  });
});

describe("Home: while the sign-in check is pending", () => {
  it("shows the short message, not the long explanation", () => {
    const pending = deferred<Response>();
    fakeFetch({ "GET /api/auth/me": () => pending.promise });
    render(<Home />);

    expect(screen.getByRole("status").textContent).toBe("Connecting to the server...");
  });
});

describe("Home: when the host is limiting requests", () => {
  it("says so on the sign-in check, offers no retry and asks only once", async () => {
    const { requests } = fakeFetch({ "GET /api/auth/me": hostLimit });
    render(<Home />);

    const text = await alertText();
    expect(screen.getByRole("heading", { name: "The server is busy right now" })).toBeTruthy();
    expect(text).toContain("This app runs on free hosting");
    expect(text).toContain("Please wait a few minutes, then reload this page.");
    expect(retryButton()).toBeNull();
    // A host limit must never look like being signed out.
    expect(screen.queryByRole("link", { name: "Sign in with Google" })).toBeNull();

    await sleep(50);
    expect(requests.filter((request) => request.path === "/api/auth/me")).toHaveLength(1);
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
    fakeFetch({
      "GET /api/auth/me": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    render(<Home />);

    expect(await alertText()).toContain("Could not reach the server.");
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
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

    expect(await screen.findByText("No applications yet.")).toBeTruthy();
  });
});
