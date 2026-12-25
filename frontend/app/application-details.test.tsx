import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { ApplicationDocument, InterviewStage, JobApplication } from "@/lib/api";
import { fakeFetch, json, plainText, type FakeRoute } from "@/test/support";
import { ApplicationsSection } from "./applications-section";

// A fixed zone, so the local-to-UTC checks mean the same on a laptop in India and on a UTC runner.
beforeAll(() => {
  vi.stubEnv("TZ", "Asia/Kolkata");
});
afterAll(() => {
  vi.unstubAllEnvs();
});

const phoneScreen: InterviewStage = {
  id: 3,
  stageName: "Phone screen",
  scheduledAt: "2027-01-05T04:30:00+00:00",
  outcome: "Pending",
  notes: "Invented stage note",
};

const cv: ApplicationDocument = { id: 4, type: "Cv", label: "CV version 1", notes: null };

function application(overrides: Partial<JobApplication> = {}): JobApplication {
  return {
    id: 5,
    company: "Acme Example",
    roleTitle: "Engineer",
    status: "Applied",
    dateApplied: "2026-01-10",
    notes: null,
    createdAt: "2026-01-10T00:00:00Z",
    updatedAt: "2026-01-10T00:00:00Z",
    interviewStages: [phoneScreen],
    documents: [cv],
    ...overrides,
  };
}

const STAGES = "/api/job-applications/5/interview-stages";
const DOCUMENTS = "/api/job-applications/5/documents";

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const missing = (name: string) => screen.queryByRole("button", { name }) === null;
const box = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const stageList = () => within(screen.getByRole("region", { name: "Interview stages" }));

async function setup(routes: Record<string, FakeRoute>, item: JobApplication = application()) {
  const fake = fakeFetch({ "GET /api/job-applications": () => json(200, [item]), ...routes });
  const onSignedOut = vi.fn();
  const user = userEvent.setup();
  render(<ApplicationsSection onSignedOut={onSignedOut} />);
  await user.click(await screen.findByRole("button", { name: "Stages and documents for Acme Example, Engineer" }));
  const writes = () => fake.requests.filter((request) => request.method !== "GET");
  return { user, onSignedOut, writes };
}

describe("the stages and documents panel", () => {
  it("lists stages soonest first, with unscheduled ones last", async () => {
    await setup(
      {},
      application({
        interviewStages: [
          { id: 1, stageName: "Not booked", scheduledAt: null, outcome: "Pending", notes: null },
          { id: 2, stageName: "Later", scheduledAt: "2027-02-01T04:30:00+00:00", outcome: "Pending", notes: null },
          phoneScreen,
        ],
      }),
    );

    const rows = stageList().getAllByRole("listitem").map((row) => row.textContent);

    expect(rows[0]).toContain("Phone screen");
    expect(rows[1]).toContain("Later");
    expect(rows[2]).toContain("Not booked");
    expect(rows[2]).toContain("Not scheduled");
  });

  it("offers nothing else while a form is open", async () => {
    const { user } = await setup({});

    await user.click(button("Add stage"));

    expect(missing("Add application")).toBe(true);
    expect(missing("Edit Acme Example, Engineer")).toBe(true);
    expect(missing("Hide stages and documents for Acme Example, Engineer")).toBe(true);
    expect(missing("Add document")).toBe(true);
    expect(missing("Edit document CV version 1")).toBe(true);

    await user.click(button("Cancel"));

    expect(missing("Add application")).toBe(false);
  });
});

describe("interview stages", () => {
  it("sends the time in UTC and counts the new stage", async () => {
    const saved: InterviewStage = { ...phoneScreen, id: 8, stageName: "Technical", notes: null };
    const { user, writes } = await setup({ [`POST ${STAGES}`]: () => json(201, saved) });

    await user.click(button("Add stage"));
    await user.type(box("Stage"), "  Technical ");
    fireEvent.change(box("Date and time"), { target: { value: "2027-02-01T10:00" } });
    await user.click(button("Save"));

    expect(await screen.findByText(/2 interview stages/)).toBeTruthy();
    expect(writes()).toHaveLength(1);
    expect(writes()[0].body).toEqual({
      stageName: "Technical",
      scheduledAt: "2027-02-01T04:30:00.000Z",
      outcome: "Pending",
      notes: null,
    });
  });

  it("shows the local time when editing and sends every field back", async () => {
    const saved: InterviewStage = { ...phoneScreen, outcome: "Passed" };
    const { user, writes } = await setup({ [`PUT ${STAGES}/3`]: () => json(200, saved) });

    await user.click(button("Edit stage Phone screen"));
    expect(box("Date and time").value).toBe("2027-01-05T10:00");

    await user.selectOptions(box("Outcome"), "Passed");
    await user.click(button("Save"));

    expect(await screen.findByText(/· Passed/)).toBeTruthy();
    expect(writes()[0].body).toEqual({
      stageName: "Phone screen",
      scheduledAt: "2027-01-05T04:30:00+00:00",
      outcome: "Passed",
      notes: "Invented stage note",
    });
  });

  it("deletes only after confirmation", async () => {
    const { user, writes } = await setup({ [`DELETE ${STAGES}/3`]: () => new Response(null, { status: 204 }) });

    await user.click(button("Delete stage Phone screen"));
    await user.click(button("Cancel"));
    expect(writes()).toHaveLength(0);

    await user.click(button("Delete stage Phone screen"));
    await user.click(button("Yes, delete"));

    expect(await screen.findByText("No stages yet.")).toBeTruthy();
    expect(screen.getByText(/0 interview stages/)).toBeTruthy();
  });

  it("keeps the typed text after a failed save and does not retry", async () => {
    const { user, writes } = await setup({ [`POST ${STAGES}`]: () => plainText(500, "boom") });

    await user.click(button("Add stage"));
    await user.type(box("Stage"), "Final round");
    await user.click(button("Save"));

    expect((await screen.findByRole("alert")).textContent).toContain("HTTP 500");
    expect(box("Stage").value).toBe("Final round");
    expect(writes()).toHaveLength(1);
  });

  it("signs out when the session has ended", async () => {
    const { user, onSignedOut } = await setup({ [`POST ${STAGES}`]: () => new Response(null, { status: 401 }) });

    await user.click(button("Add stage"));
    await user.type(box("Stage"), "Final round");
    await user.click(button("Save"));

    await vi.waitFor(() => expect(onSignedOut).toHaveBeenCalledTimes(1));
  });
});

describe("documents", () => {
  it("adds one with its type and label", async () => {
    const saved: ApplicationDocument = { id: 9, type: "CoverLetter", label: "Letter v2", notes: null };
    const { user, writes } = await setup({ [`POST ${DOCUMENTS}`]: () => json(201, saved) });

    await user.click(button("Add document"));
    await user.selectOptions(box("Type"), "Cover letter");
    await user.type(box("Label"), " Letter v2 ");
    await user.click(button("Save"));

    expect(await screen.findByText(/2 documents/)).toBeTruthy();
    expect(writes()[0].body).toEqual({ type: "CoverLetter", label: "Letter v2", notes: null });
  });

  it("removes one that was already deleted elsewhere", async () => {
    const { user } = await setup({ [`DELETE ${DOCUMENTS}/4`]: () => new Response(null, { status: 404 }) });

    await user.click(button("Delete document CV version 1"));
    await user.click(button("Yes, delete"));

    expect(await screen.findByText("No documents yet.")).toBeTruthy();
  });
});

describe("the notes limit", () => {
  it.each(["Add stage", "Add document", "Edit Acme Example, Engineer"])(
    "blocks saving more than 5000 characters (%s)",
    async (opener) => {
      const { user } = await setup({});
      await user.click(button(opener));
      if (opener === "Add stage") await user.type(box("Stage"), "Final round");
      if (opener === "Add document") await user.type(box("Label"), "CV v2");

      await user.click(box("Notes"));
      await user.paste("n".repeat(5000));
      expect(button("Save").disabled).toBe(false);

      await user.paste("n");

      expect(button("Save").disabled).toBe(true);
      expect(screen.getByRole("alert").textContent).toContain("1 over");
    },
  );
});
