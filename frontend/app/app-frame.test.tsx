import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CurrentUser } from "@/lib/api";
import { fakeFetch } from "@/test/support";
import { AccountMenu, AppFrame, BottomBar, useView } from "./app-frame";

const JANE: CurrentUser = { userId: "7", email: "jane@example.invalid", displayName: "Jane Example", isAdmin: false };

function App() {
  const view = useView();
  return (
    <AppFrame view={view}>
      <p>{view}</p>
      <BottomBar view={view} />
    </AppFrame>
  );
}

const main = () => within(screen.getByRole("navigation", { name: "Main" }));
const bottom = () => within(screen.getByRole("navigation", { name: "Pages" }));

describe("the two parts of the app", () => {
  let scrollTo: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    scrollTo = vi.spyOn(window, "scrollTo");
  });
  afterEach(() => {
    scrollTo.mockRestore();
    window.location.hash = "";
  });

  it("start with the applications, and are marked in both menus", async () => {
    render(<App />);
    expect(screen.getByText("applications")).toBeTruthy();
    expect(main().getByRole("link", { current: "page" }).textContent).toBe("Applications");

    await userEvent.click(bottom().getByRole("link", { name: "CV check" }));

    expect(await screen.findByText("cv-check")).toBeTruthy();
    expect(main().getByRole("link", { current: "page" }).textContent).toBe("CV check");
    expect(bottom().getByRole("link", { current: "page" }).textContent).toBe("CV check");
  });

  it("each start at their top, but a link to a status in the list leaves the page where it is", async () => {
    render(<App />);
    window.location.hash = "#status-applied";
    await new Promise((done) => setTimeout(done, 20));
    expect(screen.getByText("applications")).toBeTruthy();
    expect(scrollTo).not.toHaveBeenCalled();

    await userEvent.click(main().getByRole("link", { name: "CV check" }));

    await screen.findByText("cv-check");
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ top: 0, behavior: "instant" });
  });
});

describe("AccountMenu", () => {
  const setup = (user: CurrentUser, status = 204) => {
    fakeFetch({ "POST /api/auth/logout": () => new Response(null, { status }) });
    const onSignedOut = vi.fn();
    render(<AccountMenu user={user} onSignedOut={onSignedOut} />);
    return onSignedOut;
  };

  it("shows whose account it is, and opens the menu it names", () => {
    setup(JANE);
    const opener = screen.getByRole("button", { name: "Account of Jane Example" });

    expect(opener.textContent).toContain("J");
    const menu = document.getElementById(opener.getAttribute("popovertarget")!)!;
    expect(menu.getAttribute("popover")).toBe("auto");
    expect(menu.textContent).toContain("jane@example.invalid");
    expect(menu.textContent).not.toContain("Admin");
  });

  it.each([
    [{ ...JANE, displayName: null }, "Account of jane@example.invalid"],
    [{ ...JANE, displayName: null, email: null }, "Account of userId 7"],
  ])("falls back to the email address, then to the id", (user, name) => {
    setup(user);

    expect(screen.getByRole("button", { name })).toBeTruthy();
  });

  it("tells an admin that they are one", () => {
    setup({ ...JANE, isAdmin: true });

    expect(screen.getByText("Admin")).toBeTruthy();
  });

  it("signs out", async () => {
    const onSignedOut = setup(JANE);

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    await vi.waitFor(() => expect(onSignedOut).toHaveBeenCalledOnce());
  });

  it("says so when signing out did not work", async () => {
    const onSignedOut = setup(JANE, 500);

    await userEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect((await screen.findByRole("alert")).textContent).toContain("You are still signed in.");
    expect(screen.getByRole<HTMLButtonElement>("button", { name: "Sign out" }).disabled).toBe(false);
    expect(onSignedOut).not.toHaveBeenCalled();
  });
});
