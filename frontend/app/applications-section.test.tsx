import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ApplicationsSection } from "./applications-section";
import { todayLocal } from "./application-form";
import type { JobApplication } from "@/lib/api";
import { deferred, fakeFetch, json, plainText, type FakeRoute } from "@/test/support";

function application(overrides: Partial<JobApplication> = {}): JobApplication {
  return {
    id: 5,
    company: "Acme Example",
    roleTitle: "Engineer",
    status: "Applied",
    dateApplied: "2026-01-10",
    notes: "Invented note",
    createdAt: "2026-01-10T00:00:00Z",
    updatedAt: "2026-01-10T00:00:00Z",
    interviewStages: [],
    documents: [],
    ...overrides,
  };
}

const LIST = "GET /api/job-applications";
const CREATE = "POST /api/job-applications";
const UPDATE = "PUT /api/job-applications/5";
const REMOVE = "DELETE /api/job-applications/5";

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const box = (name: string) => screen.getByLabelText<HTMLInputElement>(name);

async function setup(routes: Record<string, FakeRoute>, items: JobApplication[] = [application()]) {
  const fake = fakeFetch({ [LIST]: () => json(200, items), ...routes });
  const onSignedOut = vi.fn();
  const user = userEvent.setup();
  render(<ApplicationsSection onSignedOut={onSignedOut} />);
  await screen.findByRole("button", { name: "Add application" });
  const writes = () => fake.requests.filter((request) => request.method !== "GET");
  return { user, onSignedOut, writes };
}

async function fillNew(user: ReturnType<typeof userEvent.setup>) {
  await user.click(button("Add application"));
  await user.type(box("Company"), "  Globex Example ");
  await user.type(box("Role"), "Developer");
}

describe("adding an application", () => {
  it("cannot be saved until it has a company and a role", async () => {
    const { user } = await setup({});
    await user.click(button("Add application"));
    expect(button("Save").disabled).toBe(true);

    await user.type(box("Company"), "   ");
    await user.type(box("Role"), "Developer");

    expect(button("Save").disabled).toBe(true);
  });

  it("sends trimmed values and lists the new one in date order", async () => {
    const saved = application({ id: 9, company: "Globex Example", roleTitle: "Developer", dateApplied: "2026-02-01" });
    const { user, writes } = await setup({ [CREATE]: () => json(201, saved) });

    await fillNew(user);
    await user.click(button("Save"));

    expect(await screen.findByRole("button", { name: "Add application" })).toBeTruthy();
    expect(writes()).toHaveLength(1);
    expect(writes()[0].body).toEqual({
      company: "Globex Example",
      roleTitle: "Developer",
      status: "Wishlist",
      dateApplied: todayLocal(),
      notes: null,
    });
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows[0]).toContain("Globex Example");
    expect(rows[1]).toContain("Acme Example");
  });

  it("sends one request however often Save is pressed", async () => {
    const pending = deferred<Response>();
    const { user, writes } = await setup({ [CREATE]: () => pending.promise });

    await fillNew(user);
    await user.click(button("Save"));
    await user.type(box("Role"), "{Enter}");

    expect(button("Saving...").disabled).toBe(true);
    expect(writes()).toHaveLength(1);
  });

  it.each([
    ["the host's limit", () => plainText(429, "Too Many Requests"), "The free host is limiting requests right now."],
    ["a rejection", () => json(400, { title: "SERVER WORDING" }), "The server rejected those details."],
    [
      "a dropped connection",
      () => {
        throw new TypeError("Failed to fetch");
      },
      "check whether the change was saved",
    ],
  ])("keeps what was typed after %s and does not retry", async (_name, route, message) => {
    const { user, writes } = await setup({ [CREATE]: route as FakeRoute });

    await fillNew(user);
    await user.click(button("Save"));

    expect((await screen.findByRole("alert")).textContent).toContain(message);
    expect(box("Company").value).toBe("  Globex Example ");
    expect(writes()).toHaveLength(1);
  });

  it("returns to sign-in when the session has ended", async () => {
    const { user, onSignedOut } = await setup({ [CREATE]: () => new Response(null, { status: 401 }) });

    await fillNew(user);
    await user.click(button("Save"));

    expect(onSignedOut).toHaveBeenCalledOnce();
  });
});

describe("an application card", () => {
  const day = new Date(2026, 0, 10).toLocaleDateString(undefined, { dateStyle: "medium" });

  it("shows the applied day as a readable date", async () => {
    await setup({});

    expect(screen.getByText(`Applied ${day} · 0 interview stages · 0 documents`)).toBeTruthy();
  });

  it("does not claim a Wishlist item was applied for", async () => {
    await setup({}, [application({ status: "Wishlist" })]);

    expect(screen.getByText("Not applied yet · 0 interview stages · 0 documents")).toBeTruthy();
  });
});

describe("editing an application", () => {
  it("sends every field, so an untouched note survives", async () => {
    const { user, writes } = await setup({ [UPDATE]: () => json(200, application({ status: "Offer" })) });

    await user.click(button("Edit Acme Example, Engineer"));
    expect(box("Notes").value).toBe("Invented note");
    await user.selectOptions(screen.getByLabelText("Status"), "Offer");
    await user.click(button("Save"));

    expect(await screen.findByText("Offer")).toBeTruthy();
    expect(writes()[0].body).toEqual({
      company: "Acme Example",
      roleTitle: "Engineer",
      status: "Offer",
      dateApplied: "2026-01-10",
      notes: "Invented note",
    });
  });
});

describe("deleting an application", () => {
  it("asks first, and Cancel sends nothing", async () => {
    const { user, writes } = await setup({});

    await user.click(button("Delete Acme Example, Engineer"));
    expect(screen.getByText(/interview stages and documents are deleted too/)).toBeTruthy();
    await user.click(button("Cancel"));

    expect(writes()).toHaveLength(0);
    expect(screen.getByText("Acme Example")).toBeTruthy();
  });

  it.each([204, 404])("removes the row when the server answers %i", async (status) => {
    const { user, writes } = await setup({ [REMOVE]: () => new Response(null, { status }) });

    await user.click(button("Delete Acme Example, Engineer"));
    await user.click(button("Yes, delete"));

    expect(await screen.findByText("No applications yet.")).toBeTruthy();
    expect(writes()).toHaveLength(1);
  });

  it("keeps the row and says why when it fails", async () => {
    const { user } = await setup({ [REMOVE]: () => plainText(500, "boom") });

    await user.click(button("Delete Acme Example, Engineer"));
    await user.click(button("Yes, delete"));

    expect((await screen.findByRole("alert")).textContent).toContain("HTTP 500");
    expect(screen.getByText("Acme Example")).toBeTruthy();
  });
});

describe("todayLocal", () => {
  it("is the calendar date where the visitor is, not the UTC date", () => {
    expect(todayLocal(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
  });
});
