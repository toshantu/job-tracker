import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { LandingPage } from "./landing-page";

const nothing = () => undefined;

describe("LandingPage", () => {
  it("opens the sign-in dialog from every button that promises it", async () => {
    const onSignIn = vi.fn();
    render(<LandingPage onSignIn={onSignIn} />);

    const buttons = [
      screen.getByRole("button", { name: "Sign in" }),
      ...screen.getAllByRole("button", { name: "Get started" }),
    ];
    for (const button of buttons) await userEvent.click(button);

    expect(buttons).toHaveLength(4); // the header has two, the opening one, the closing band one
    expect(onSignIn).toHaveBeenCalledTimes(4);
  });

  it("has a section behind every link that stays on the page", () => {
    const { container } = render(<LandingPage onSignIn={nothing} />);

    const targets = [...container.querySelectorAll('a[href^="#"]')].map((link) => link.getAttribute("href"));

    expect(targets).toEqual(["#how-it-works", "#your-data"]);
    for (const target of targets) expect(container.querySelector(target!)).toBeTruthy();
  });

  it("shows bars that agree with the numbers above them", () => {
    render(<LandingPage onSignIn={nothing} />);

    for (const [text, found, total] of [
      ["Required keywords: 5 of 6 found in your CV (83%)", 5, 6],
      ["Preferred keywords: 2 of 4 found in your CV (50%)", 2, 4],
    ] as const) {
      const cells = [...screen.getByText(text).nextElementSibling!.children];
      expect(cells).toHaveLength(total);
      expect(cells.filter((cell) => cell.childElementCount > 0)).toHaveLength(found);
    }
  });

  // These are promises to the people who sign in. If the app stops keeping one, the page has to change too.
  it.each([
    /every application, interview and document belongs to one account/i,
    /gets your name and email address, never your password/i,
    /sends your text to an AI provider, Groq/i,
    /does not store it/i,
    /You write down which CV you sent\. The file itself stays with you\./i,
  ])("tells people what happens to their data: %s", (promise) => {
    render(<LandingPage onSignIn={nothing} />);

    expect(screen.getByText(promise)).toBeTruthy();
  });
});
