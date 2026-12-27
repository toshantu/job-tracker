import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import Home from "./page";
import {
  CV_TEXT,
  JOB_DESCRIPTION,
  SAMPLE_KEYWORDS,
  fakeFetch,
  json,
  reportBody,
  type FakeRoute,
} from "@/test/support";

const ME = { userId: "7", email: "jane@example.invalid", displayName: "Jane Example", isAdmin: false };

function signedInRoutes(overrides: Record<string, FakeRoute> = {}): Record<string, FakeRoute> {
  return {
    "GET /api/auth/me": () => json(200, ME),
    "GET /api/job-applications": () => json(200, []),
    "POST /api/auth/logout": () => new Response(null, { status: 204 }),
    "POST /api/ai/keyword-gap": () => json(200, reportBody(SAMPLE_KEYWORDS)),
    ...overrides,
  };
}

const ANALYZER = "Check a job description against your CV";
const analyzerHeading = () => screen.findByRole("heading", { name: ANALYZER });
const goToCvCheck = async () => {
  await userEvent.click((await screen.findAllByRole("link", { name: "CV check" }))[0]);
  return analyzerHeading();
};
const landingHeading = () => screen.findByRole("heading", { name: "Know where every job application stands" });

// The part of the app that is shown is in the address, and each test starts from the plain one.
afterEach(() => {
  window.location.hash = "";
});

describe("Home: where the analyzer appears", () => {
  it("is not offered to someone who is signed out", async () => {
    const { requests } = fakeFetch({ "GET /api/auth/me": () => new Response(null, { status: 401 }) });
    render(<Home />);

    expect(await landingHeading()).toBeTruthy();

    expect(screen.queryByRole("heading", { name: "Check a job description against your CV" })).toBeNull();
    expect(screen.queryByLabelText("CV")).toBeNull();
    expect(requests.map((request) => `${request.method} ${request.path}`)).toEqual(["GET /api/auth/me"]);
  });

  it("has a place of its own when someone is signed in, and the app opens with the applications", async () => {
    fakeFetch(signedInRoutes());
    render(<Home />);

    expect(await screen.findByRole("heading", { name: "Add your first application" })).toBeTruthy();
    expect(screen.getByText("Jane Example")).toBeTruthy();
    expect(screen.queryByRole("heading", { name: ANALYZER })).toBeNull();

    expect(await goToCvCheck()).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Your applications" })).toBeNull();
  });

  it("opens from its own address, so a reload or a bookmark comes back to it", async () => {
    window.location.hash = "#cv-check";
    fakeFetch(signedInRoutes());
    render(<Home />);

    expect(await analyzerHeading()).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Your applications" })).toBeNull();
  });

  it("keeps what was typed while someone looks at their applications", async () => {
    fakeFetch(signedInRoutes());
    const user = userEvent.setup();
    render(<Home />);
    await goToCvCheck();
    await user.click(screen.getByLabelText("CV"));
    await user.paste(CV_TEXT);

    await user.click(screen.getAllByRole("link", { name: "Applications" })[0]);
    expect(await screen.findByRole("heading", { name: "Your applications" })).toBeTruthy();
    await goToCvCheck();

    expect(screen.getByLabelText<HTMLTextAreaElement>("CV").value).toBe(CV_TEXT);
  });

  it("still works when the applications fail to load", async () => {
    const { requests } = fakeFetch(
      signedInRoutes({ "GET /api/job-applications": () => new Response("boom", { status: 500 }) }),
    );
    const user = userEvent.setup();
    render(<Home />);

    expect((await screen.findByRole("alert")).textContent).toContain("Could not load your applications.");
    await goToCvCheck();
    await user.click(screen.getByLabelText("Job description"));
    await user.paste(JOB_DESCRIPTION);
    await user.click(screen.getByLabelText("CV"));
    await user.paste(CV_TEXT);
    await user.click(screen.getByRole("button", { name: "Analyze" }));

    expect(await screen.findByRole("heading", { name: "Keyword overlap" })).toBeTruthy();
    expect(requests.filter((request) => request.path === "/api/ai/keyword-gap")).toHaveLength(1);
  });
});

describe("Home: the end of a session", () => {
  it("returns to the landing page when the session ends during an analysis", async () => {
    fakeFetch(signedInRoutes({ "POST /api/ai/keyword-gap": () => new Response(null, { status: 401 }) }));
    const user = userEvent.setup();
    render(<Home />);
    await goToCvCheck();
    await user.click(screen.getByLabelText("Job description"));
    await user.paste(JOB_DESCRIPTION);
    await user.click(screen.getByLabelText("CV"));
    await user.paste(CV_TEXT);

    await user.click(screen.getByRole("button", { name: "Analyze" }));

    expect(await landingHeading()).toBeTruthy();
    expect(screen.queryByLabelText("CV")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("removes the analyzer, and everything typed into it, when the person signs out", async () => {
    fakeFetch(signedInRoutes());
    const user = userEvent.setup();
    render(<Home />);
    await goToCvCheck();
    await user.click(screen.getByLabelText("CV"));
    await user.paste(CV_TEXT);
    expect(screen.getByLabelText<HTMLTextAreaElement>("CV").value).toBe(CV_TEXT);

    await user.click(screen.getByRole("button", { name: "Sign out" }));

    expect(await landingHeading()).toBeTruthy();
    expect(screen.queryByLabelText("CV")).toBeNull();
    expect(document.body.textContent).not.toContain(CV_TEXT);
  });
});
