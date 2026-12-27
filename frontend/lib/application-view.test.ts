import { describe, expect, it } from "vitest";
import type { ApplicationStatus, InterviewStage, JobApplication } from "@/lib/api";
import {
  groupApplications,
  hasGoneQuiet,
  matchesSearch,
  nextStep,
  soFar,
  stagesInOrder,
  upcomingInterviews,
  waitingItems,
} from "./application-view";

const NOW = new Date("2026-12-27T12:00:00");

let nextId = 1;

function stage(overrides: Partial<InterviewStage> = {}): InterviewStage {
  return { id: nextId++, stageName: "Phone screen", scheduledAt: null, outcome: "Pending", notes: null, ...overrides };
}

function application(status: ApplicationStatus, overrides: Partial<JobApplication> = {}): JobApplication {
  const id = nextId++;
  return {
    id,
    company: `Company ${id}`,
    roleTitle: "Engineer",
    status,
    dateApplied: "2026-12-20",
    notes: null,
    createdAt: "2026-12-20T00:00:00Z",
    updatedAt: "2026-12-20T00:00:00Z",
    interviewStages: [],
    documents: [],
    ...overrides,
  };
}

const TOMORROW = "2026-12-28T11:30:00";
const NEXT_WEEK = "2027-01-04T09:00:00";
const YESTERDAY = "2026-12-26T10:00:00";
const LONG_AGO = "2026-12-01T10:00:00";

describe("groupApplications", () => {
  it("puts the furthest along first, and everything that has ended together", () => {
    const groups = groupApplications(
      (["Withdrawn", "Wishlist", "Accepted", "Applied", "Rejected", "Interviewing", "Offer"] as const).map((status) =>
        application(status),
      ),
    );

    expect(groups.map((group) => [group.name, group.applications.map((item) => item.status)])).toEqual([
      ["Offer", ["Offer"]],
      ["Interviewing", ["Interviewing"]],
      ["Applied", ["Applied"]],
      ["Wishlist", ["Wishlist"]],
      ["Closed", ["Withdrawn", "Accepted", "Rejected"]],
    ]);
  });

  it("keeps a place for a status nothing is in", () => {
    expect(groupApplications([]).map((group) => group.applications.length)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("matchesSearch", () => {
  const item = application("Applied", { company: "Acme Example", roleTitle: "Senior Developer" });

  it.each([
    ["", true],
    ["  acme ", true],
    ["DEVELOPER", true],
    ["engineer", false],
  ])("looks for %j in the company and the role: %s", (search, found) => {
    expect(matchesSearch(item, search)).toBe(found);
  });
});

describe("stagesInOrder", () => {
  it("is soonest first, then the ones without a time in the order they were added", () => {
    const [second, late, first, soon] = [stage({ id: 90 }), stage({ scheduledAt: NEXT_WEEK }), stage({ id: 80 }), stage({ scheduledAt: TOMORROW })];

    expect(stagesInOrder([second, late, first, soon])).toEqual([soon, late, first, second]);
  });
});

describe("upcomingInterviews", () => {
  it("leaves out what has been, what is decided, and applications that have ended", () => {
    const next = application("Interviewing", {
      interviewStages: [
        stage({ scheduledAt: YESTERDAY }),
        stage({ scheduledAt: NEXT_WEEK, stageName: "Second" }),
        stage({ scheduledAt: TOMORROW, outcome: "Cancelled" }),
        stage(),
      ],
    });
    const sooner = application("Applied", { interviewStages: [stage({ scheduledAt: TOMORROW, stageName: "First" })] });
    const ended = application("Withdrawn", { interviewStages: [stage({ scheduledAt: TOMORROW })] });

    expect(upcomingInterviews([next, sooner, ended], NOW).map((interview) => interview.stage.stageName)).toEqual([
      "First",
      "Second",
    ]);
  });
});

describe("nextStep", () => {
  const passed = stage({ stageName: "Phone screen", scheduledAt: LONG_AGO, outcome: "Passed" });

  it.each<[string, JobApplication, string, string | RegExp | null]>([
    ["the next interview", application("Interviewing", { interviewStages: [passed, stage({ stageName: "Final", scheduledAt: TOMORROW })] }), "Final", /28.*11:30/],
    ["an interview that has been, without a result", application("Interviewing", { interviewStages: [stage({ stageName: "Final", scheduledAt: YESTERDAY })] }), "Record how it went", /^Final, .*26/],
    ["an interview without a date", application("Interviewing", { interviewStages: [passed, stage({ stageName: "Final" })] }), "Final", "Not scheduled"],
    ["the last result, when nothing is planned", application("Interviewing", { interviewStages: [passed] }), "Waiting for the next step", "Phone screen, passed"],
    ["interviews that still have to be added", application("Interviewing"), "No interviews added yet", null],
    ["an offer", application("Offer", { interviewStages: [passed, stage({ outcome: "Cancelled" })] }), "Reply to the offer", "1 of 2 stages passed"],
    ["an offer without interviews", application("Offer"), "Reply to the offer", null],
    ["an application of today", application("Applied", { dateApplied: "2026-12-27" }), "Waiting for a reply", "Sent today"],
    ["one of yesterday", application("Applied", { dateApplied: "2026-12-26" }), "Waiting for a reply", "1 day so far"],
    ["one of three weeks ago", application("Applied", { dateApplied: "2026-12-06" }), "Waiting for a reply", "21 days so far"],
    ["one of longer ago", application("Applied", { dateApplied: "2026-12-05" }), "No reply for 22 days", null],
    ["the notes of a wish", application("Wishlist", { notes: "Closes 8 January." }), "Closes 8 January.", null],
    ["a wish without notes", application("Wishlist"), "Not applied yet", null],
    ["how far a rejected one came", application("Rejected", { interviewStages: [passed, stage({ stageName: "Final", outcome: "Failed", scheduledAt: YESTERDAY })] }), "Final, failed", null],
    ["a rejection without interviews", application("Rejected"), "No interview", null],
    ["nothing for a withdrawn one", application("Withdrawn"), "", null],
  ])("shows %s", (_name, item, text, detail) => {
    const step = nextStep(item, NOW);

    expect(step.text).toBe(text);
    if (detail instanceof RegExp) expect(step.detail).toMatch(detail);
    else expect(step.detail).toBe(detail);
  });

  it("marks only a long silence as late", () => {
    expect(nextStep(application("Applied", { dateApplied: "2026-12-05" }), NOW).tone).toBe("late");
    expect(nextStep(application("Applied", { dateApplied: "2026-12-06" }), NOW).tone).toBe("normal");
  });
});

describe("hasGoneQuiet", () => {
  it("is only about applications that never got an answer", () => {
    const old = { dateApplied: "2026-11-01" };

    expect(hasGoneQuiet(application("Applied", old), NOW)).toBe(true);
    expect(hasGoneQuiet(application("Applied", { ...old, interviewStages: [stage()] }), NOW)).toBe(false);
    expect(hasGoneQuiet(application("Interviewing", old), NOW)).toBe(false);
    expect(hasGoneQuiet(application("Wishlist", old), NOW)).toBe(false);
  });
});

describe("waitingItems", () => {
  const offer = application("Offer", { company: "Acme" });
  const quiet = application("Applied", { company: "Globex", dateApplied: "2026-11-01" });
  const been = application("Interviewing", { company: "Initech", interviewStages: [stage({ scheduledAt: YESTERDAY })] });
  const booked = (when: string, company: string) =>
    application("Interviewing", { company, interviewStages: [stage({ scheduledAt: when })] });

  it("has nothing to say when nothing waits", () => {
    expect(waitingItems([application("Applied"), application("Rejected")], NOW)).toEqual([]);
  });

  it("starts with the most pressing, and stops at three", () => {
    const items = waitingItems([booked(TOMORROW, "Soon"), booked(NEXT_WEEK, "Later"), quiet, been, offer], NOW);

    expect(items.map((item) => item.text)).toEqual([
      "Acme made you an offer",
      "Record how it went at Initech",
      "Globex has gone quiet",
    ]);
    expect(items[1].detail).toBe("Phone screen, yesterday");
    expect(items.map((item) => item.target)).toEqual([
      { application: offer.id },
      { application: been.id },
      { application: quiet.id },
    ]);
  });

  it("names the second interview, because the first one has a card of its own", () => {
    const items = waitingItems([booked(NEXT_WEEK, "Later"), booked(TOMORROW, "Soon")], NOW);

    expect(items.map((item) => item.text)).toEqual(["Phone screen, Later"]);
  });

  it("leads to the group when there are several", () => {
    const items = waitingItems(
      [offer, application("Offer", { company: "Umbrella" }), quiet, application("Applied", { dateApplied: "2026-10-01" })],
      NOW,
    );

    expect(items[0]).toMatchObject({ text: "You have 2 offers to answer", detail: "Acme, Umbrella", target: { group: "Offer" } });
    expect(items[1]).toMatchObject({ text: "2 applications have gone quiet", target: { group: "Applied" } });
  });
});

describe("soFar", () => {
  it("counts every step only once per application, and leaves the wishlist out", () => {
    const figures = soFar(
      [
        application("Wishlist", { dateApplied: "2026-01-01" }),
        application("Applied", { dateApplied: "2026-11-02" }),
        application("Applied", { interviewStages: [stage()] }), // an answer, but no interview so far
        application("Interviewing", { interviewStages: [stage({ scheduledAt: TOMORROW })] }),
        application("Interviewing", { interviewStages: [stage({ outcome: "Passed" }), stage({ outcome: "Passed" })] }),
        application("Rejected"),
        application("Withdrawn"), // their own step, not an answer
        application("Offer", { interviewStages: [stage({ scheduledAt: YESTERDAY })] }),
        application("Accepted", { interviewStages: [stage({ outcome: "Cancelled" })] }),
      ],
      NOW,
    );

    expect(figures).toEqual({
      sent: 8,
      heardBack: 6,
      interviewed: 2,
      offers: 2,
      since: new Date(2026, 10, 2),
    });
  });

  it("has no start while nothing was sent", () => {
    expect(soFar([application("Wishlist")], NOW)).toMatchObject({ sent: 0, since: null });
  });
});
