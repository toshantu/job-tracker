import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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

const row = () => within(screen.getByRole("rowheader")).getByRole("button");
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const missing = (name: string) => screen.queryByRole("button", { name }) === null;
const box = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const stageList = () => within(screen.getByRole("region", { name: "Interview stages" }));
const documentList = () => within(screen.getByRole("region", { name: "Documents" }));

async function setup(routes: Record<string, FakeRoute>, item: JobApplication = application()) {
  const fake = fakeFetch({ "GET /api/job-applications": () => json(200, [item]), ...routes });
  const onSignedOut = vi.fn();
  const user = userEvent.setup();
  render(<ApplicationsSection onSignedOut={onSignedOut} />);
  await waitFor(row);
  await user.click(row());
  const writes = () => fake.requests.filter((request) => request.method !== "GET");
  return { user, onSignedOut, writes };
}

describe("the stages and documents of an application", () => {
  it("start with the day of applying, then the stages, soonest first and unscheduled ones last", async () => {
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

    expect(rows[0]).toContain("Applied");
    expect(rows[1]).toContain("Phone screen");
    expect(rows[2]).toContain("Later");
    expect(rows[3]).toContain("Not booked");
    expect(rows[3]).toContain("Not scheduled");
  });

  it("do not claim that a Wishlist item was applied for", async () => {
    await setup({}, application({ status: "Wishlist" }));

    expect(stageList().getAllByRole("listitem")[0].textContent).toBe("Not applied yet");
  });

  it("offer nothing else while a form is open", async () => {
    const { user } = await setup({});

    await user.click(button("Add stage"));

    expect(missing("Edit")).toBe(true);
    expect(missing("Delete application")).toBe(true);
    expect(missing("Add document")).toBe(true);
    expect(missing("Edit document CV version 1")).toBe(true);

    await user.click(button("Cancel"));

    expect(missing("Edit")).toBe(false);
    expect(missing("Add document")).toBe(false);
  });
});

describe("interview stages", () => {
  it("sends the time in UTC and lists the new stage", async () => {
    const saved: InterviewStage = { ...phoneScreen, id: 8, stageName: "Technical", notes: null };
    const { user, writes } = await setup({ [`POST ${STAGES}`]: () => json(201, saved) });

    await user.click(button("Add stage"));
    await user.type(box("Stage"), "  Technical ");
    fireEvent.change(box("Date and time"), { target: { value: "2027-02-01T10:00" } });
    await user.click(button("Save"));

    await waitFor(() => expect(stageList().getAllByRole("listitem")).toHaveLength(3));
    expect(stageList().getByText("Technical")).toBeTruthy();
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

    expect(await stageList().findByText("Passed")).toBeTruthy();
    expect(row().closest("tr")!.textContent).not.toContain("Record how it went");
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

    await waitFor(() => expect(stageList().getAllByRole("listitem")).toHaveLength(1));
    expect(stageList().queryByText("Phone screen")).toBeNull();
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

describe("typed text that is not saved", () => {
  it.each([
    ["a stage", "Add stage", "Stage"],
    ["a document", "Add document", "Label"],
  ])("is not lost without a question: %s", async (_name, opener, field) => {
    const { user } = await setup({});
    await user.click(button(opener));
    await user.type(box(field), "Half a na");

    await user.click(button("Close"));

    expect(screen.getByRole("dialog").textContent).toContain("You have changes that are not saved.");
    await user.click(button("Keep editing"));
    expect(box(field).value).toBe("Half a na");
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

    await waitFor(() => expect(documentList().getAllByRole("listitem")).toHaveLength(2));
    expect(documentList().getByText("Letter v2")).toBeTruthy();
    expect(writes()[0].body).toEqual({ type: "CoverLetter", label: "Letter v2", notes: null });
  });

  it("removes one that was already deleted elsewhere", async () => {
    const { user } = await setup({ [`DELETE ${DOCUMENTS}/4`]: () => new Response(null, { status: 404 }) });

    await user.click(button("Delete document CV version 1"));
    await user.click(button("Yes, delete"));

    await waitFor(() => expect(documentList().queryByRole("listitem")).toBeNull());
  });
});

describe("the notes limit", () => {
  it.each(["Add stage", "Add document", "Edit"])(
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
