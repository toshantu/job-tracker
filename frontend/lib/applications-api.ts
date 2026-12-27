import {
  isHostBusy,
  type ApplicationStatus,
  type DocumentType,
  type InterviewOutcome,
  type InterviewStage,
  type ApplicationDocument,
  type JobApplication,
} from "@/lib/api";

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  "Wishlist",
  "Applied",
  "Interviewing",
  "Offer",
  "Accepted",
  "Rejected",
  "Withdrawn",
];

export const INTERVIEW_OUTCOMES: InterviewOutcome[] = ["Pending", "Passed", "Failed", "Cancelled"];

export const DOCUMENT_TYPES: Record<DocumentType, string> = { Cv: "CV", CoverLetter: "Cover letter" };

// These mirror the limits on the server's request records. The server stays the authority.
export const MAX_NAME_CHARS = 200;
export const MAX_NOTES_CHARS = 5000;

export interface ApplicationInput {
  company: string;
  roleTitle: string;
  status: ApplicationStatus;
  dateApplied: string; // yyyy-MM-dd
  notes: string | null;
}

export interface StageInput {
  stageName: string;
  scheduledAt: string | null; // ISO 8601, sent in UTC
  outcome: InterviewOutcome;
  notes: string | null;
}

export interface DocumentInput {
  type: DocumentType;
  label: string;
  notes: string | null;
}

export type SaveResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "unauthorized" }
  | { kind: "gone" }
  | { kind: "error"; message: string };

const failed = (message: string) => ({ kind: "error" as const, message });

// Never rejects, and never retries: repeating a POST could create the same record twice.
async function send(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body?: ApplicationInput | StageInput | DocumentInput,
): Promise<SaveResult<Response>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method,
      cache: "no-store",
      headers: body && { "Content-Type": "application/json" },
      body: body && JSON.stringify(body),
    });
  } catch {
    // The request may have reached the server before the connection dropped.
    return failed("Could not reach the server. Reload the page to check whether the change was saved.");
  }

  if (response.ok) return { kind: "ok", data: response };
  if (response.status === 401) return { kind: "unauthorized" };
  if (response.status === 404) return { kind: "gone" };
  if (response.status === 400) return failed("The server rejected those details. Check the fields and try again.");
  if (isHostBusy(response.status)) {
    return failed("The free host is limiting requests right now. Please wait a few minutes before trying again.");
  }
  return failed(`The server responded with HTTP ${response.status}.`);
}

async function readSaved<T>(result: SaveResult<Response>): Promise<SaveResult<T>> {
  if (result.kind !== "ok") return result;
  try {
    return { kind: "ok", data: (await result.data.json()) as T };
  } catch {
    return failed("The change was sent, but the answer could not be read. Reload the page to check it.");
  }
}

export async function createApplication(input: ApplicationInput) {
  return readSaved<JobApplication>(await send("POST", "/api/job-applications", input));
}

export async function updateApplication(id: number, input: ApplicationInput) {
  return readSaved<JobApplication>(await send("PUT", `/api/job-applications/${id}`, input));
}

export async function deleteApplication(id: number) {
  return send("DELETE", `/api/job-applications/${id}`);
}

// Stages and documents are nested under their application, so the URL says which one owns them.
// The server checks that the signed-in user owns that application.
const stagesPath = (applicationId: number) => `/api/job-applications/${applicationId}/interview-stages`;
const documentsPath = (applicationId: number) => `/api/job-applications/${applicationId}/documents`;

export async function createStage(applicationId: number, input: StageInput) {
  return readSaved<InterviewStage>(await send("POST", stagesPath(applicationId), input));
}

export async function updateStage(applicationId: number, id: number, input: StageInput) {
  return readSaved<InterviewStage>(await send("PUT", `${stagesPath(applicationId)}/${id}`, input));
}

export async function deleteStage(applicationId: number, id: number) {
  return send("DELETE", `${stagesPath(applicationId)}/${id}`);
}

export async function createDocument(applicationId: number, input: DocumentInput) {
  return readSaved<ApplicationDocument>(await send("POST", documentsPath(applicationId), input));
}

export async function updateDocument(applicationId: number, id: number, input: DocumentInput) {
  return readSaved<ApplicationDocument>(await send("PUT", `${documentsPath(applicationId)}/${id}`, input));
}

export async function deleteDocument(applicationId: number, id: number) {
  return send("DELETE", `${documentsPath(applicationId)}/${id}`);
}
