import { isHostBusy, type ApplicationStatus, type JobApplication } from "@/lib/api";

export const APPLICATION_STATUSES: ApplicationStatus[] = [
  "Wishlist",
  "Applied",
  "Interviewing",
  "Offer",
  "Accepted",
  "Rejected",
  "Withdrawn",
];

// Mirrors StringLength(200) on the server's request records. The server stays the authority.
export const MAX_NAME_CHARS = 200;

export interface ApplicationInput {
  company: string;
  roleTitle: string;
  status: ApplicationStatus;
  dateApplied: string; // yyyy-MM-dd
  notes: string | null;
}

export type SaveResult<T> =
  | { kind: "ok"; data: T }
  | { kind: "unauthorized" }
  | { kind: "gone" }
  | { kind: "error"; message: string };

const failed = (message: string) => ({ kind: "error" as const, message });

// Never rejects, and never retries: repeating a POST could create the same application twice.
async function send(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body?: ApplicationInput,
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

async function readSaved(result: SaveResult<Response>): Promise<SaveResult<JobApplication>> {
  if (result.kind !== "ok") return result;
  try {
    return { kind: "ok", data: (await result.data.json()) as JobApplication };
  } catch {
    return failed("The change was sent, but the answer could not be read. Reload the page to check it.");
  }
}

export async function createApplication(input: ApplicationInput) {
  return readSaved(await send("POST", "/api/job-applications", input));
}

export async function updateApplication(id: number, input: ApplicationInput) {
  return readSaved(await send("PUT", `/api/job-applications/${id}`, input));
}

export async function deleteApplication(id: number) {
  return send("DELETE", `/api/job-applications/${id}`);
}
