import type { ApplicationStatus, InterviewStage, JobApplication } from "@/lib/api";
import { dayToDate, daysBetween, longTime, relativeDay, shortTime } from "@/lib/dates";

// Everything the applications page works out from the list the server sends. No React in here: these are
// plain functions, so each rule can be read and tested by itself.

// ---- Groups ---------------------------------------------------------------------------------------

// Furthest along first. "Closed" gathers the three ways an application can end.
export const GROUP_NAMES = ["Offer", "Interviewing", "Applied", "Wishlist", "Closed"] as const;

export type GroupName = (typeof GROUP_NAMES)[number];

const GROUP_OF: Record<ApplicationStatus, GroupName> = {
  Offer: "Offer",
  Interviewing: "Interviewing",
  Applied: "Applied",
  Wishlist: "Wishlist",
  Accepted: "Closed",
  Rejected: "Closed",
  Withdrawn: "Closed",
};

export interface Group {
  name: GroupName;
  applications: JobApplication[];
}

// Always all five, so that a status keeps its place on the map while it is empty.
export function groupApplications(applications: JobApplication[]): Group[] {
  return GROUP_NAMES.map((name) => ({
    name,
    applications: applications.filter((application) => GROUP_OF[application.status] === name),
  }));
}

export function matchesSearch(application: JobApplication, search: string): boolean {
  const text = `${application.company} ${application.roleTitle}`.toLocaleLowerCase();
  return text.includes(search.trim().toLocaleLowerCase());
}

// ---- Interview stages -----------------------------------------------------------------------------

// Soonest first, and stages without a time last.
export function stagesInOrder(stages: InterviewStage[]): InterviewStage[] {
  const time = (stage: InterviewStage) => (stage.scheduledAt === null ? Infinity : Date.parse(stage.scheduledAt));
  // Two stages without a time compare as Infinity - Infinity, which is NaN, so the ids decide.
  return [...stages].sort((a, b) => time(a) - time(b) || a.id - b.id);
}

export interface Interview {
  application: JobApplication;
  stage: InterviewStage;
  at: Date;
}

const isOpen = (application: JobApplication) => GROUP_OF[application.status] !== "Closed";

function pendingInterviews(applications: JobApplication[]): Interview[] {
  return applications
    .filter(isOpen)
    .flatMap((application) =>
      application.interviewStages.flatMap((stage) =>
        stage.outcome === "Pending" && stage.scheduledAt !== null
          ? [{ application, stage, at: new Date(stage.scheduledAt) }]
          : [],
      ),
    )
    .sort((a, b) => a.at.getTime() - b.at.getTime());
}

// Interviews still to come, soonest first.
export function upcomingInterviews(applications: JobApplication[], now: Date): Interview[] {
  return pendingInterviews(applications).filter((interview) => interview.at > now);
}

// Interviews that have been, but are still marked "Pending", latest first.
export function unrecordedInterviews(applications: JobApplication[], now: Date): Interview[] {
  return pendingInterviews(applications)
    .filter((interview) => interview.at <= now)
    .reverse();
}

// ---- The next step of one application -------------------------------------------------------------

export interface NextStep {
  text: string;
  detail: string | null;
  inOneLine: string; // both together, for where there is only one line
  tone: "normal" | "quiet" | "late";
}

const QUIET_AFTER_DAYS = 21;

function daysSinceApplied(application: JobApplication, now: Date): number {
  return daysBetween(dayToDate(application.dateApplied), now);
}

// Sent, no interview so far, and no answer for more than three weeks.
export function hasGoneQuiet(application: JobApplication, now: Date): boolean {
  return (
    application.status === "Applied" &&
    application.interviewStages.length === 0 &&
    daysSinceApplied(application, now) > QUIET_AFTER_DAYS
  );
}

function step(text: string, detail: string | null = null, more: Partial<NextStep> = {}): NextStep {
  return { text, detail, inOneLine: detail === null ? text : `${text}, ${detail}`, tone: "normal", ...more };
}

const stageResult = (stage: InterviewStage) => `${stage.stageName}, ${stage.outcome.toLowerCase()}`;

export function nextStep(application: JobApplication, now: Date): NextStep {
  const stages = stagesInOrder(application.interviewStages);
  const last = stages.at(-1);

  if (!isOpen(application)) {
    if (last) return step(stageResult(last), null, { tone: "quiet" });
    return step(application.status === "Rejected" ? "No interview" : "", null, { tone: "quiet" });
  }

  const next = upcomingInterviews([application], now)[0];
  if (next) return step(next.stage.stageName, shortTime(next.at, now));

  const unrecorded = unrecordedInterviews([application], now)[0];
  if (unrecorded) {
    const { stageName } = unrecorded.stage;
    return step("Record how it went", `${stageName}, ${shortTime(unrecorded.at, now)}`, {
      inOneLine: `${stageName}: record how it went`,
    });
  }

  if (application.status === "Offer") {
    const passed = stages.filter((stage) => stage.outcome === "Passed").length;
    return step("Reply to the offer", stages.length > 0 ? `${passed} of ${stages.length} stages passed` : null);
  }

  const undated = stages.find((stage) => stage.outcome === "Pending");
  if (undated) {
    return step(undated.stageName, "Not scheduled", { inOneLine: `${undated.stageName}, not scheduled` });
  }

  if (application.status === "Wishlist") {
    return application.notes ? step(application.notes) : step("Not applied yet", null, { tone: "quiet" });
  }
  if (last) {
    return step("Waiting for the next step", stageResult(last), { inOneLine: `${stageResult(last)}, waiting` });
  }
  if (application.status === "Interviewing") return step("No interviews added yet", null, { tone: "quiet" });

  const days = daysSinceApplied(application, now);
  if (hasGoneQuiet(application, now)) return step(`No reply for ${days} days`, null, { tone: "late" });
  if (days < 1) return step("Waiting for a reply", "Sent today", { inOneLine: "Sent today" });
  return step("Waiting for a reply", days === 1 ? "1 day so far" : `${days} days so far`);
}

// ---- What is waiting for the person ----------------------------------------------------------------

export interface WaitingItem {
  text: string;
  detail: string;
  // One application to open, or a group to go to when there are several.
  target: { application: number } | { group: GroupName };
}

// Beside the next interview, the most pressing first.
export function waitingItems(applications: JobApplication[], now: Date): WaitingItem[] {
  const items: WaitingItem[] = [];

  const offers = applications.filter((application) => application.status === "Offer");
  if (offers.length === 1) {
    items.push({
      text: `${offers[0].company} made you an offer`,
      detail: "Reply when you have compared it",
      target: { application: offers[0].id },
    });
  } else if (offers.length > 1) {
    items.push({
      text: `You have ${offers.length} offers to answer`,
      detail: offers.map((offer) => offer.company).join(", "),
      target: { group: "Offer" },
    });
  }

  const unrecorded = unrecordedInterviews(applications, now)[0];
  if (unrecorded) {
    items.push({
      text: `Record how it went at ${unrecorded.application.company}`,
      detail: `${unrecorded.stage.stageName}, ${relativeDay(unrecorded.at, now)}`,
      target: { application: unrecorded.application.id },
    });
  }

  const quiet = applications.filter((application) => hasGoneQuiet(application, now));
  if (quiet.length > 0) {
    items.push({
      text: quiet.length === 1 ? `${quiet[0].company} has gone quiet` : `${quiet.length} applications have gone quiet`,
      detail: "No reply in over three weeks",
      target: quiet.length === 1 ? { application: quiet[0].id } : { group: "Applied" },
    });
  }

  const second = upcomingInterviews(applications, now)[1];
  if (second) {
    items.push({
      text: `${second.stage.stageName}, ${second.application.company}`,
      detail: longTime(second.at, now),
      target: { application: second.application.id },
    });
  }

  return items.slice(0, 3);
}

// ---- What it has all led to -------------------------------------------------------------------------

export interface Figures {
  sent: number;
  heardBack: number;
  interviewed: number;
  offers: number;
  since: Date | null;
}

export function soFar(applications: JobApplication[], now: Date): Figures {
  const sent = applications.filter((application) => application.status !== "Wishlist");
  const interviewed = sent.filter((application) =>
    application.interviewStages.some(
      (stage) =>
        stage.outcome === "Passed" ||
        stage.outcome === "Failed" ||
        (stage.outcome === "Pending" && stage.scheduledAt !== null && new Date(stage.scheduledAt) <= now),
    ),
  );
  // Any stage is an answer, and so is any status the employer decides. Withdrawing is the person's own step.
  const heardBack = sent.filter(
    (application) =>
      application.interviewStages.length > 0 || (application.status !== "Applied" && application.status !== "Withdrawn"),
  );
  const days = sent.map((application) => application.dateApplied).sort();

  return {
    sent: sent.length,
    heardBack: heardBack.length,
    interviewed: interviewed.length,
    offers: sent.filter((application) => application.status === "Offer" || application.status === "Accepted").length,
    since: days.length > 0 ? dayToDate(days[0]) : null,
  };
}
