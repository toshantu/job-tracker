import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ConnectingNotice } from "./connecting-notice";

const SHORT = "Connecting to the server...";
const SLOW = /^Still connecting\./;

describe("ConnectingNotice", () => {
  it("starts with a short message and no explanation", () => {
    render(<ConnectingNotice />);

    expect(screen.getByRole("status").textContent).toBe(SHORT);
    expect(screen.queryByText(SLOW)).toBeNull();
  });

  it("explains the wait once it has gone on for a while", async () => {
    render(<ConnectingNotice slowAfterMs={20} />);
    expect(screen.getByRole("status").textContent).toBe(SHORT);

    const slow = await screen.findByText(SLOW);

    expect(slow.textContent).toContain("waking up from sleep (free-tier hosting)");
    expect(slow.textContent).toContain("up to a minute");
    expect(screen.queryByText(SHORT)).toBeNull();
  });

  it("cancels its timer when it is removed from the page", () => {
    vi.useFakeTimers();
    try {
      const before = vi.getTimerCount();
      const { unmount } = render(<ConnectingNotice slowAfterMs={20} />);
      expect(vi.getTimerCount()).toBe(before + 1);

      unmount();

      expect(vi.getTimerCount()).toBe(before);
    } finally {
      vi.useRealTimers();
    }
  });
});
