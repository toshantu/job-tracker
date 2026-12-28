import { describe, expect, it } from "vitest";
import { fetchCurrentUser, fetchJobApplications, isHostBusy } from "@/lib/api";
import { fakeFetch, plainText } from "@/test/support";

const signal = () => new AbortController().signal;

describe("reading JSON from the server: failures", () => {
  it("carries the HTTP status of a failed answer", async () => {
    fakeFetch({ "GET /api/auth/me": () => plainText(500, "boom") });

    expect(await fetchCurrentUser(signal())).toEqual({
      kind: "error",
      message: "The server responded with HTTP 500.",
      status: 500,
    });
  });

  it("carries a 429 from the host on both routes read this way", async () => {
    fakeFetch({
      "GET /api/auth/me": () => plainText(429, "Too Many Requests"),
      "GET /api/job-applications": () => plainText(429, "Too Many Requests"),
    });

    for (const result of [await fetchCurrentUser(signal()), await fetchJobApplications(signal())]) {
      expect(result).toMatchObject({ kind: "error", status: 429 });
    }
  });

  it("has no status when the server could not be reached", async () => {
    fakeFetch({
      "GET /api/auth/me": () => {
        throw new TypeError("Failed to fetch");
      },
    });

    const result = await fetchCurrentUser(signal());

    expect(result).toEqual({ kind: "error", message: "Could not reach the server." });
    expect(result).not.toHaveProperty("status");
  });

  it("has no status when a good answer is not JSON", async () => {
    fakeFetch({ "GET /api/auth/me": () => plainText(200, "OK") });

    const result = await fetchCurrentUser(signal());

    expect(result).toEqual({ kind: "error", message: "The server sent an unexpected response." });
    expect(result).not.toHaveProperty("status");
  });
});

describe("isHostBusy", () => {
  it("is true only for HTTP 429", () => {
    expect(isHostBusy(429)).toBe(true);
    for (const status of [undefined, 401, 403, 500, 502, 503, 504]) {
      expect(isHostBusy(status)).toBe(false);
    }
  });
});
