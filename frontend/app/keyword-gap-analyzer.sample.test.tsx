import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { KeywordGapAnalyzer } from "./keyword-gap-analyzer";
import { KEYWORD_GAP_MAX_CV_CHARS, KEYWORD_GAP_MAX_JOB_DESCRIPTION_CHARS } from "@/lib/api";
import { SAMPLE_CV_TEXT, SAMPLE_JOB_DESCRIPTION } from "@/lib/sample-text";
import { CV_TEXT, JOB_DESCRIPTION, fakeFetch } from "@/test/support";

const jobBox = () => screen.getByLabelText<HTMLTextAreaElement>("Job description");
const cvBox = () => screen.getByLabelText<HTMLTextAreaElement>("CV");
const sampleButton = () => screen.queryByRole("button", { name: "Try with sample text" });
const characters = (text: string) => text.length.toLocaleString("en-US");

function setup() {
  const requests = fakeFetch({}).requests;
  const user = userEvent.setup();
  render(<KeywordGapAnalyzer onSignedOut={vi.fn()} />);
  return { user, requests };
}

describe("the sample-text button", () => {
  it("is offered on an empty form, with an explanation", () => {
    setup();

    expect(sampleButton()).toBeTruthy();
    expect(
      screen.getByText("Fills in an invented job description and CV so you can try the analyzer without your own."),
    ).toBeTruthy();
  });

  it("fills both boxes and starts nothing", async () => {
    const { user, requests } = setup();

    await user.click(sampleButton()!);

    expect(jobBox().value).toBe(SAMPLE_JOB_DESCRIPTION);
    expect(cvBox().value).toBe(SAMPLE_CV_TEXT);
    expect(screen.getByText(`${characters(SAMPLE_JOB_DESCRIPTION)} of 6,000 characters`)).toBeTruthy();
    expect(screen.getByText(`${characters(SAMPLE_CV_TEXT)} of 7,000 characters`)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: /^analy/i }).disabled).toBe(false);
    expect(requests).toHaveLength(0);
  });

  it("is not offered while either box has text, so it cannot overwrite anything", async () => {
    const { user } = setup();

    await user.click(jobBox());
    await user.paste(JOB_DESCRIPTION);
    expect(sampleButton()).toBeNull();

    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(sampleButton()).toBeTruthy();

    await user.click(cvBox());
    await user.paste(CV_TEXT);
    expect(sampleButton()).toBeNull();
    expect(cvBox().value).toBe(CV_TEXT);
  });

  it("comes back after Clear", async () => {
    const { user } = setup();
    await user.click(sampleButton()!);
    expect(sampleButton()).toBeNull();

    await user.click(screen.getByRole("button", { name: "Clear" }));

    expect(sampleButton()).toBeTruthy();
    expect(jobBox().value).toBe("");
    expect(cvBox().value).toBe("");
  });
});

describe("the sample texts", () => {
  it("fit the limits and contain nothing that looks like contact details", () => {
    expect(SAMPLE_JOB_DESCRIPTION.length).toBeLessThanOrEqual(KEYWORD_GAP_MAX_JOB_DESCRIPTION_CHARS);
    expect(SAMPLE_CV_TEXT.length).toBeLessThanOrEqual(KEYWORD_GAP_MAX_CV_CHARS);

    for (const text of [SAMPLE_JOB_DESCRIPTION, SAMPLE_CV_TEXT]) {
      expect(text).not.toContain("@");
      expect(text).not.toMatch(/https?:|www\./i);
      expect(text).not.toMatch(/\d{5,}/);
    }
  });
});
