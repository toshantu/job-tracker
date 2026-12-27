import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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

const signedOut = () => new Response(null, { status: 401 });

const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const box = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
// There are several ways to add one, for different screen sizes. The tests see them all, and use the first.
const addButton = () => screen.getAllByRole("button", { name: "Add application" })[0];
const group = (name: string) => screen.getByRole("table", { name: new RegExp(`^${name}`) });
const companiesIn = (name: string) =>
  within(group(name))
    .getAllByRole("rowheader")
    .map((cell) => cell.textContent);
const row = (company: string) => screen.getByRole("rowheader", { name: new RegExp(company) }).closest("tr")!;
const opener = (company: string) => within(row(company)).getByRole("button");
const statusOf = (company: string) => screen.getByLabelText<HTMLSelectElement>(`Status of ${company}`);
const details = (name: string) => screen.getByRole("complementary", { name });
const nothingOpen = () => screen.queryByRole("complementary") === null;

async function setup(routes: Record<string, FakeRoute>, items: JobApplication[] = [application()]) {
  const fake = fakeFetch({ [LIST]: () => json(200, items), ...routes });
  const onSignedOut = vi.fn();
  const user = userEvent.setup();
  render(<ApplicationsSection onSignedOut={onSignedOut} />);
  await waitFor(addButton);
  const writes = () => fake.requests.filter((request) => request.method !== "GET");
  return { user, onSignedOut, writes, routes: fake.routes };
}

async function fillNew(user: ReturnType<typeof userEvent.setup>) {
  await user.click(addButton());
  await user.type(box("Company"), "  Globex Example ");
  await user.type(box("Role"), "Developer");
}

describe("adding an application", () => {
  it("starts from an invitation when there is none yet", async () => {
    const { user } = await setup({}, []);
    expect(screen.getByRole("heading", { name: "Add your first application" })).toBeTruthy();

    await user.click(addButton());

    expect(document.activeElement).toBe(box("Company"));
  });

  it("cannot be saved until it has a company and a role", async () => {
    const { user } = await setup({});
    await user.click(addButton());
    expect(button("Save").disabled).toBe(true);

    await user.type(box("Company"), "   ");
    await user.type(box("Role"), "Developer");

    expect(button("Save").disabled).toBe(true);
  });

  it("sends trimmed values, lists the new one in date order and puts the keyboard on it", async () => {
    const saved = application({ id: 9, company: "Globex Example", roleTitle: "Developer", dateApplied: "2026-02-01" });
    const { user, writes } = await setup({ [CREATE]: () => json(201, saved) });

    await fillNew(user);
    await user.click(button("Save"));

    await waitFor(() => expect(nothingOpen()).toBe(true));
    expect(writes()).toHaveLength(1);
    expect(writes()[0].body).toEqual({
      company: "Globex Example",
      roleTitle: "Developer",
      status: "Wishlist",
      dateApplied: todayLocal(),
      notes: null,
    });
    const [first, second] = companiesIn("Applied");
    expect(first).toContain("Globex Example");
    expect(second).toContain("Acme Example");
    expect(document.activeElement).toBe(opener("Globex Example"));
  });

  it("drops a search that would hide the new one", async () => {
    const saved = application({ id: 9, company: "Globex Example" });
    const { user } = await setup({ [CREATE]: () => json(201, saved) });
    await user.type(box("Search applications"), "acme");

    await fillNew(user);
    await user.click(button("Save"));

    await waitFor(() => expect(row("Globex Example")).toBeTruthy());
    expect(box("Search applications").value).toBe("");
  });

  it("throws the text away on Cancel, but asks first when it is closed in another way", async () => {
    const { user, writes } = await setup({});

    await fillNew(user);
    await user.click(button("Close"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    await user.click(button("Keep editing"));
    expect(box("Role").value).toBe("Developer");

    await user.click(button("Cancel"));
    expect(nothingOpen()).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(writes()).toEqual([]);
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
    const { user, onSignedOut } = await setup({ [CREATE]: signedOut });

    await fillNew(user);
    await user.click(button("Save"));

    expect(onSignedOut).toHaveBeenCalledOnce();
  });
});

describe("the list", () => {
  const SEVERAL = [
    application({ id: 1, company: "Alpha Example", status: "Rejected" }),
    application({ id: 2, company: "Beta Example", status: "Wishlist", notes: null }),
    application({ id: 3, company: "Gamma Example", status: "Offer", roleTitle: "Analyst" }),
    application({ id: 4, company: "Delta Example", status: "Accepted" }),
    application({ id: 5, company: "Acme Example", status: "Applied" }),
  ];

  it("has a table for each status in use, furthest along first, and one for all that has ended", async () => {
    await setup({}, SEVERAL);

    const tables = screen.getAllByRole("table").map((table) => document.getElementById(table.getAttribute("aria-labelledby")!)!.textContent);

    expect(tables).toEqual(["Offer1", "Applied1", "Wishlist1", "Closed2"]);
    expect(companiesIn("Closed")).toHaveLength(2);
  });

  it("shows the day of applying, but not for one that is only on the wishlist", async () => {
    await setup({}, SEVERAL);
    const day = new Date(2026, 0, 10).toLocaleDateString(undefined, { day: "numeric", month: "short" });

    expect(row("Acme Example").textContent).toContain(day);
    expect(row("Beta Example").textContent).not.toContain(day);
    expect(row("Beta Example").textContent).toContain("Not applied yet");
  });

  it("finds applications by company or role, and counts what it found", async () => {
    const { user } = await setup({}, SEVERAL);
    const map = within(screen.getByRole("navigation", { name: "Go to a status" }));
    expect(map.getByRole("link", { name: "Applied 1" })).toBeTruthy();

    await user.type(box("Search applications"), " ANALYST ");

    expect(screen.getAllByRole("rowheader")).toHaveLength(1);
    expect(companiesIn("Offer")[0]).toContain("Gamma Example");
    // Nothing to go to any more, so it is no longer a link.
    expect(map.queryByRole("link", { name: "Applied 0" })).toBeNull();
    expect(map.getAllByRole("link")).toHaveLength(1);
  });

  it("says so when nothing matches", async () => {
    const { user } = await setup({});

    await user.type(box("Search applications"), "zzz");

    expect(screen.getByText("No applications match “zzz”.")).toBeTruthy();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("opens the details from anywhere in a row, except from its status", async () => {
    const { user } = await setup({});

    await user.click(statusOf("Acme Example"));
    expect(nothingOpen()).toBe(true);

    await user.click(row("Acme Example"));
    expect(details("Acme Example")).toBeTruthy();
  });
});

describe("changing a status in the list", () => {
  it("moves the row at once, sends every field, and says what happened", async () => {
    const answer = deferred<Response>();
    const { user, writes } = await setup({ [UPDATE]: () => answer.promise });

    await user.selectOptions(statusOf("Acme Example"), "Offer");

    // The server has not answered yet.
    expect(companiesIn("Offer")[0]).toContain("Acme Example");
    expect(screen.getByRole("status").textContent).toContain("Acme Example moved to Offer.");
    expect(writes()[0].body).toEqual({
      company: "Acme Example",
      roleTitle: "Engineer",
      status: "Offer",
      dateApplied: "2026-01-10",
      notes: "Invented note",
    });

    await act(async () => answer.resolve(json(200, application({ status: "Offer" }))));
    expect(companiesIn("Offer")[0]).toContain("Acme Example");
    expect(writes()).toHaveLength(1);
  });

  it("keeps the keyboard on the status that was changed", async () => {
    const { user } = await setup({ [UPDATE]: () => json(200, application({ status: "Offer" })) });

    await user.selectOptions(statusOf("Acme Example"), "Offer");

    await waitFor(() => expect(companiesIn("Offer")).toHaveLength(1));
    expect(document.activeElement).toBe(statusOf("Acme Example"));
  });

  it("can be undone, which is saved too", async () => {
    const { user, writes, routes } = await setup({ [UPDATE]: () => json(200, application({ status: "Offer" })) });
    await user.selectOptions(statusOf("Acme Example"), "Offer");

    routes[UPDATE] = () => json(200, application());
    await user.click(button("Undo"));

    await waitFor(() => expect(companiesIn("Applied")[0]).toContain("Acme Example"));
    expect(writes().map((write) => (write.body as JobApplication).status)).toEqual(["Offer", "Applied"]);
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    // The button they pressed is gone, so the keyboard goes on from the row.
    expect(document.activeElement).toBe(statusOf("Acme Example"));
  });

  it("goes back and says why when it could not be saved, and can be tried again", async () => {
    const { user, writes, routes } = await setup({ [UPDATE]: () => plainText(500, "boom") });

    await user.selectOptions(statusOf("Acme Example"), "Offer");

    await waitFor(() =>
      expect(screen.getByRole("status").textContent).toContain(
        "Could not move Acme Example to Offer. The server responded with HTTP 500.",
      ),
    );
    expect(companiesIn("Applied")[0]).toContain("Acme Example");
    expect(document.activeElement).toBe(statusOf("Acme Example"));
    expect(writes()).toHaveLength(1);

    routes[UPDATE] = () => json(200, application({ status: "Offer" }));
    await user.click(button("Try again"));

    await waitFor(() => expect(companiesIn("Offer")[0]).toContain("Acme Example"));
    expect(writes()).toHaveLength(2);
  });

  it("sends a second change only after the first was answered, so they cannot overtake each other", async () => {
    const answers = [deferred<Response>(), deferred<Response>()];
    let sent = 0;
    const { user, writes } = await setup({ [UPDATE]: () => answers[sent++].promise });

    await user.selectOptions(statusOf("Acme Example"), "Interviewing");
    await user.selectOptions(statusOf("Acme Example"), "Offer");
    expect(companiesIn("Offer")[0]).toContain("Acme Example");
    expect(writes()).toHaveLength(1);

    // The answer to the first save has newer notes in it, written somewhere else. The second must keep them.
    await act(async () => answers[0].resolve(json(200, application({ status: "Interviewing", notes: "Newer" }))));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1].body).toMatchObject({ status: "Offer", notes: "Newer" });
    expect(companiesIn("Offer")[0]).toContain("Acme Example");

    await act(async () => answers[1].resolve(json(200, application({ status: "Offer", notes: "Newer" }))));
    expect(companiesIn("Offer")[0]).toContain("Acme Example");
  });

  it("does not lose a stage that was added while the status was being saved", async () => {
    const answer = deferred<Response>();
    const stage = { id: 8, stageName: "Technical", scheduledAt: null, outcome: "Pending", notes: null };
    const { user } = await setup({
      [UPDATE]: () => answer.promise,
      "POST /api/job-applications/5/interview-stages": () => json(201, stage),
    });
    await user.click(opener("Acme Example"));
    await user.selectOptions(statusOf("Acme Example"), "Interviewing");
    await user.click(button("Add stage"));
    await user.type(box("Stage"), "Technical");
    await user.click(button("Save"));
    await within(details("Acme Example")).findByText("Technical");

    // This answer was on its way before the stage existed.
    await act(async () => answer.resolve(json(200, application({ status: "Interviewing" }))));

    expect(within(details("Acme Example")).getByText("Technical")).toBeTruthy();
    expect(companiesIn("Interviewing")).toHaveLength(1);
  });

  it("returns to sign-in when the session has ended", async () => {
    const { user, onSignedOut } = await setup({ [UPDATE]: signedOut });

    await user.selectOptions(statusOf("Acme Example"), "Offer");

    await waitFor(() => expect(onSignedOut).toHaveBeenCalledOnce());
  });
});

describe("the details of an application", () => {
  it("take the keyboard with them, and give it back when they close", async () => {
    const { user } = await setup({});

    await user.click(opener("Acme Example"));
    expect(document.activeElement).toBe(details("Acme Example"));
    expect(opener("Acme Example").getAttribute("aria-expanded")).toBe("true");

    await user.click(button("Close"));
    expect(nothingOpen()).toBe(true);
    expect(document.activeElement).toBe(opener("Acme Example"));
  });

  it("close on Escape, except from a list, which Escape closes first", async () => {
    const { user } = await setup({});
    await user.click(opener("Acme Example"));

    within(details("Acme Example")).getByLabelText("Status").focus();
    await user.keyboard("{Escape}");
    expect(nothingOpen()).toBe(false);

    button("Edit").focus();
    await user.keyboard("{Escape}");
    expect(nothingOpen()).toBe(true);
  });

  it("give the keyboard back to the row even when its status changed meanwhile", async () => {
    const { user } = await setup({ [UPDATE]: () => json(200, application({ status: "Offer" })) });
    await user.click(opener("Acme Example"));

    await user.selectOptions(within(details("Acme Example")).getByLabelText("Status"), "Offer");
    await waitFor(() => expect(companiesIn("Offer")).toHaveLength(1));
    await user.click(button("Close"));

    expect(document.activeElement).toBe(opener("Acme Example"));
  });

  it("make way for another application when nothing was typed", async () => {
    const { user } = await setup({}, [application(), application({ id: 6, company: "Initech Example" })]);
    await user.click(opener("Acme Example"));
    await user.click(button("Edit"));

    await user.click(opener("Initech Example"));

    expect(details("Initech Example")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    // The other one starts without the form that was open.
    expect(screen.queryByLabelText("Company")).toBeNull();
  });

  it("ask before they throw typed text away", async () => {
    const { user } = await setup({}, [application(), application({ id: 6, company: "Initech Example" })]);
    await user.click(opener("Acme Example"));
    await user.click(button("Edit"));
    await user.type(box("Notes"), " and more");

    await user.click(opener("Initech Example"));
    expect(screen.getByRole("dialog").textContent).toContain("You have changes that are not saved.");

    await user.click(button("Keep editing"));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(box("Notes").value).toBe("Invented note and more");

    await user.click(opener("Initech Example"));
    await user.click(button("Discard changes"));
    expect(details("Initech Example")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it.each([
    ["Edit", "Company"],
    ["Edit", "Role"],
    ["Edit", "Notes"],
    ["Add stage", "Stage"],
    ["Add stage", "Notes"],
    ["Add document", "Label"],
    ["Add document", "Notes"],
  ])("ask after typing in %s, %s", async (form, field) => {
    const { user } = await setup({});
    await user.click(opener("Acme Example"));
    await user.click(button(form));
    await user.type(box(field), "x");

    await user.click(button("Close"));

    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(nothingOpen()).toBe(false);
  });

  it("do not ask any more once the text is saved", async () => {
    const { user } = await setup({ [UPDATE]: () => json(200, application({ notes: "Invented note and more" })) });
    await user.click(opener("Acme Example"));
    await user.click(button("Edit"));
    await user.type(box("Notes"), " and more");
    await user.click(button("Save"));
    await screen.findByText("Invented note and more");

    await user.click(button("Close"));

    expect(nothingOpen()).toBe(true);
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the Back button of a phone, where the details fill the screen", () => {
  beforeEach(() => {
    window.innerWidth = 390;
    window.history.replaceState(null, "", "/");
  });
  afterEach(() => {
    window.innerWidth = 1024;
  });

  // The browser goes back a moment later, and says so with this event.
  const goBack = () =>
    act(async () => {
      const gone = new Promise((resolve) => window.addEventListener("hashchange", resolve, { once: true }));
      window.history.back();
      await gone;
    });

  it("closes the details", async () => {
    const { user } = await setup({});
    await user.click(opener("Acme Example"));
    expect(window.location.hash).toBe("#details");

    await goBack();

    expect(nothingOpen()).toBe(true);
    expect(window.location.hash).toBe("");
    expect(document.activeElement).toBe(opener("Acme Example"));
  });

  it("asks before it throws typed text away", async () => {
    const { user } = await setup({});
    await user.click(opener("Acme Example"));
    await user.click(button("Edit"));
    await user.type(box("Notes"), " and more");

    await goBack();
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(box("Notes").value).toBe("Invented note and more");

    // They stayed, so Back has to work once more.
    await user.click(button("Keep editing"));
    await goBack();
    await user.click(button("Discard changes"));

    expect(nothingOpen()).toBe(true);
    await waitFor(() => expect(window.location.hash).toBe(""));
  });

  it("has nothing left to do after the details were closed in another way", async () => {
    const saved = application({ id: 9, company: "Globex Example" });
    const { user } = await setup({ [CREATE]: () => json(201, saved) });

    await user.click(opener("Acme Example"));
    await user.click(button("Close"));
    await waitFor(() => expect(window.location.hash).toBe(""));

    await fillNew(user);
    expect(window.location.hash).toBe("#details");
    await user.click(button("Save"));
    await waitFor(() => expect(window.location.hash).toBe(""));
    expect(document.activeElement).toBe(opener("Globex Example"));
  });

  it("forgets the address of details that a reload has closed", async () => {
    window.history.replaceState(null, "", "/#details");
    await setup({});
    expect(window.location.hash).toBe("#applications");
  });

  it("is left alone on a wider screen, where the list stays beside them", async () => {
    window.innerWidth = 1024;
    const { user } = await setup({});

    await user.click(opener("Acme Example"));

    expect(details("Acme Example")).toBeTruthy();
    expect(window.location.hash).toBe("");
  });
});

describe("editing an application", () => {
  it("sends every field, so an untouched note survives", async () => {
    const { user, writes } = await setup({ [UPDATE]: () => json(200, application({ status: "Offer" })) });

    await user.click(opener("Acme Example"));
    await user.click(button("Edit"));
    expect(box("Notes").value).toBe("Invented note");
    await user.selectOptions(screen.getByLabelText("Status"), "Offer");
    await user.click(button("Save"));

    await waitFor(() => expect(companiesIn("Offer")[0]).toContain("Acme Example"));
    expect(screen.queryByLabelText("Company")).toBeNull();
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
  async function askToDelete(user: ReturnType<typeof userEvent.setup>) {
    await user.click(opener("Acme Example"));
    await user.click(button("Delete application"));
  }

  it("asks first, and Cancel sends nothing", async () => {
    const { user, writes } = await setup({});

    await askToDelete(user);
    expect(screen.getByText(/interview stages and documents are deleted too/)).toBeTruthy();
    await user.click(button("Cancel"));

    expect(writes()).toHaveLength(0);
    expect(row("Acme Example")).toBeTruthy();
  });

  it.each([204, 404])("removes the row when the server answers %i", async (status) => {
    const { user, writes } = await setup({ [REMOVE]: () => new Response(null, { status }) });

    await askToDelete(user);
    await user.click(button("Yes, delete"));

    expect(await screen.findByRole("heading", { name: "Add your first application" })).toBeTruthy();
    expect(nothingOpen()).toBe(true);
    expect(writes()).toHaveLength(1);
  });

  it("keeps the row and says why when it fails", async () => {
    const { user } = await setup({ [REMOVE]: () => plainText(500, "boom") });

    await askToDelete(user);
    await user.click(button("Yes, delete"));

    expect((await screen.findByRole("alert")).textContent).toContain("HTTP 500");
    expect(row("Acme Example")).toBeTruthy();
  });
});

describe("a save that is answered late", () => {
  const TWO = [application(), application({ id: 6, company: "Initech Example" })];

  it("does not close another application that was opened meanwhile", async () => {
    const answer = deferred<Response>();
    const { user } = await setup({ [REMOVE]: () => answer.promise }, TWO);
    await user.click(opener("Acme Example"));
    await user.click(button("Delete application"));
    await user.click(button("Yes, delete"));
    await user.click(opener("Initech Example"));
    await user.click(button("Edit"));
    await user.type(box("Notes"), " typed meanwhile");

    await act(async () => answer.resolve(new Response(null, { status: 204 })));

    expect(screen.queryByRole("rowheader", { name: /Acme Example/ })).toBeNull();
    expect(box("Notes").value).toBe("Invented note typed meanwhile");
  });

  it("does not close it after adding one either", async () => {
    const answer = deferred<Response>();
    const { user } = await setup({ [CREATE]: () => answer.promise }, TWO);
    await fillNew(user);
    await user.click(button("Save"));
    await user.click(opener("Initech Example"));
    await user.click(button("Discard changes"));

    await act(async () => answer.resolve(json(201, application({ id: 9, company: "Globex Example" }))));

    expect(row("Globex Example")).toBeTruthy();
    expect(details("Initech Example").contains(document.activeElement)).toBe(true);
  });
});

describe("todayLocal", () => {
  it("is the calendar date where the visitor is, not the UTC date", () => {
    expect(todayLocal(new Date(2026, 0, 5, 0, 30))).toBe("2026-01-05");
  });
});
