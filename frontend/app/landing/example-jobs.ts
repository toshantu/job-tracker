import type { ApplicationStatus, InterviewOutcome } from "@/lib/api";

// Invented applications for the working example on the landing page. The dates are words rather than
// calendar dates, so the example never looks out of date and the page is the same for everyone.

export interface ExampleStage {
  name: string;
  when: string | null; // null: not scheduled yet
  outcome: InterviewOutcome;
  notes?: string;
}

export interface ExampleJob {
  id: number;
  company: string;
  role: string;
  status: ApplicationStatus;
  applied: string | null; // null: not applied yet
  stages: ExampleStage[];
}

export const EXAMPLE_JOBS: ExampleJob[] = [
  {
    id: 1,
    company: "Harborlight Software",
    role: "Full-Stack Engineer",
    status: "Interviewing",
    applied: "Two weeks ago",
    stages: [
      { name: "Phone screen", when: "Last Tuesday, 10:00", outcome: "Passed", notes: "Mostly about the OAuth work." },
      {
        name: "Technical interview",
        when: "Tomorrow, 11:30",
        outcome: "Pending",
        notes: "Pairing on an API. Bring questions about on-call.",
      },
      { name: "System design", when: null, outcome: "Pending" },
    ],
  },
  {
    id: 2,
    company: "Woodgrove Bank",
    role: "Senior .NET Developer",
    status: "Interviewing",
    applied: "A month ago",
    stages: [
      { name: "Recruiter call", when: "Three weeks ago, 15:00", outcome: "Passed" },
      { name: "Take-home task", when: "Two weeks ago, 18:00", outcome: "Passed", notes: "Took about three hours." },
      { name: "Panel interview", when: "Next Thursday, 14:00", outcome: "Pending" },
    ],
  },
  {
    id: 3,
    company: "Northwind Traders",
    role: "Software Engineer II",
    status: "Offer",
    applied: "Two months ago",
    stages: [
      { name: "Phone screen", when: "Six weeks ago, 11:00", outcome: "Passed" },
      { name: "Technical interview", when: "Five weeks ago, 14:30", outcome: "Passed" },
      { name: "Final round", when: "Three weeks ago, 12:00", outcome: "Passed", notes: "Met the whole team." },
    ],
  },
  { id: 4, company: "Proseware", role: "Integrations Engineer", status: "Applied", applied: "Last Friday", stages: [] },
  { id: 5, company: "Contoso Works", role: "Platform Engineer", status: "Wishlist", applied: null, stages: [] },
  {
    id: 6,
    company: "Wide World Importers",
    role: "Backend Developer",
    status: "Rejected",
    applied: "Two months ago",
    stages: [
      { name: "Phone screen", when: "Six weeks ago, 10:30", outcome: "Failed", notes: "They wanted more Kubernetes." },
    ],
  },
];
