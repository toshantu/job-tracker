import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { WorkingExample } from "./working-example";
import { fakeFetch } from "@/test/support";

const row = (company: string) => screen.getByRole("button", { name: new RegExp(company) });
const status = (company: string) => screen.getByLabelText<HTMLSelectElement>(`Status of ${company}`);
const openCompany = () => screen.getByRole("heading").textContent;
const timeline = () => within(screen.getByRole("list")).getAllByRole("listitem").map((item) => item.textContent);

describe("WorkingExample", () => {
  it("starts with the first application open", () => {
    render(<WorkingExample />);

    expect(openCompany()).toBe("Harborlight Software");
    expect(row("Harborlight Software").getAttribute("aria-pressed")).toBe("true");
    expect(timeline()).toEqual([
      "AppliedTwo weeks ago",
      "Phone screenPassedLast Tuesday, 10:00Mostly about the OAuth work.",
      "Technical interviewPendingTomorrow, 11:30Pairing on an API. Bring questions about on-call.",
      "System designPendingNot scheduled",
    ]);
  });

  it("opens another application by mouse and by keyboard", async () => {
    const user = userEvent.setup();
    render(<WorkingExample />);

    await user.click(row("Northwind Traders"));
    expect(openCompany()).toBe("Northwind Traders");
    expect(row("Harborlight Software").getAttribute("aria-pressed")).toBe("false");

    row("Wide World Importers").focus();
    await user.keyboard("{Enter}");
    expect(openCompany()).toBe("Wide World Importers");
  });

  it("changes one status, opens that application, and sends nothing", async () => {
    const { requests } = fakeFetch({});
    render(<WorkingExample />);

    await userEvent.selectOptions(status("Proseware"), "Interviewing");

    expect(status("Proseware").value).toBe("Interviewing");
    expect(status("Contoso Works").value).toBe("Wishlist");
    expect(openCompany()).toBe("Proseware");
    expect(requests).toEqual([]);
  });

  it("counts a wishlist job as applied for from today, once its status says so", async () => {
    render(<WorkingExample />);
    await userEvent.click(row("Contoso Works"));
    expect(timeline()).toEqual(["Not applied yet"]);

    await userEvent.selectOptions(status("Contoso Works"), "Applied");

    expect(timeline()).toEqual(["AppliedToday"]);
  });

  it("puts the row of interview marks into words for screen readers", () => {
    render(<WorkingExample />);

    expect(
      screen.getByRole("img", { name: "Phone screen, passed; Technical interview, pending; System design, pending" }),
    ).toBeTruthy();
  });
});
