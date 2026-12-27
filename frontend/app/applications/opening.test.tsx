import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { InterviewStage, JobApplication } from "@/lib/api";
import { Opening } from "./opening";
import { useNow } from "./use-now";

const NOW = new Date("2026-12-27T12:00:00");

function application(id: number, overrides: Partial<JobApplication>): JobApplication {
  return {
    id,
    company: `Company ${id}`,
    roleTitle: "Engineer",
    status: "Interviewing",
    dateApplied: "2026-12-20",
    notes: null,
    createdAt: "2026-12-20T00:00:00Z",
    updatedAt: "2026-12-20T00:00:00Z",
    interviewStages: [],
    documents: [],
    ...overrides,
  };
}

const stage = (id: number, stageName: string, scheduledAt: string | null): InterviewStage => ({
  id,
  stageName,
  scheduledAt,
  outcome: "Pending",
  notes: null,
});

function setup(applications: JobApplication[], search = "") {
  const onOpen = vi.fn();
  render(
    <Opening
      applications={applications}
      now={NOW}
      search={search}
      onSearch={vi.fn()}
      onAdd={vi.fn()}
      onOpen={onOpen}
    />,
  );
  return onOpen;
}

describe("the opening", () => {
  const next = application(1, {
    interviewStages: [stage(11, "Final round", null), stage(12, "Technical interview", "2026-12-29T11:30:00")],
  });

  it("starts with the next interview, which leads to its application", async () => {
    const onOpen = setup([application(2, { status: "Applied" }), next]);
    const card = screen.getByRole("button", { name: /^Technical interview/ });

    expect(card.textContent).toContain("Company 1, Engineer");
    expect(card.textContent).toContain("In 2 days");

    await userEvent.click(card);
    expect(onOpen).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("puts what else is waiting beside it", async () => {
    const onOpen = setup([next, application(3, { status: "Offer" })]);

    await userEvent.click(screen.getByRole("button", { name: /^Company 3 made you an offer/ }));

    expect(onOpen).toHaveBeenCalledExactlyOnceWith(3);
  });

  it("leads to a group in the list when several are waiting", () => {
    setup([application(3, { status: "Offer" }), application(4, { status: "Offer" })]);

    expect(screen.getByRole("link", { name: /^You have 2 offers/ }).getAttribute("href")).toBe("#status-offer");
  });

  it("leaves both out when there is nothing to say", () => {
    setup([application(2, { status: "Applied" })]);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1); // only "Add application"
  });

  it("makes room for the matches while someone searches", () => {
    setup([next, application(3, { status: "Offer" })], "comp");

    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(1);
  });
});

describe("useNow", () => {
  function Clock() {
    return <p>{useNow().getFullYear()}</p>;
  }

  afterEach(() => vi.useRealTimers());

  it("moves on when someone comes back to the tab", () => {
    vi.useFakeTimers({ now: new Date("2026-12-31T23:00:00") });
    render(<Clock />);
    vi.setSystemTime(new Date("2027-01-01T01:00:00"));
    expect(screen.getByText("2026")).toBeTruthy();

    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });

    expect(screen.getByText("2027")).toBeTruthy();
  });
});
