"use client";

import {
  startTransition,
  useCallback,
  useEffect,
  useOptimistic,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { fetchJobApplications, isHostBusy, type ApplicationStatus, type JobApplication } from "@/lib/api";
import { groupApplications, matchesSearch, upcomingInterviews } from "@/lib/application-view";
import {
  createApplication,
  deleteApplication,
  updateApplication,
  type ApplicationInput,
  type SaveResult,
} from "@/lib/applications-api";
import { createSaveQueue } from "@/lib/save-queue";
import { NARROW_SIZES, WIDE_SIZES } from "@/lib/status-map";
import { largeButton, outlineButton, regularButton } from "@/lib/ui";
import { appColumn, BottomBar } from "./app-frame";
import { ApplicationGroups } from "./applications/application-groups";
import styles from "./applications/applications.module.css";
import { ApplicationPanel, NewApplicationPanel } from "./applications/details-panel";
import { Notice, type NoticeContent } from "./applications/notice";
import { Opening, PageTitle } from "./applications/opening";
import { SoFar } from "./applications/so-far";
import { StatusMap } from "./applications/status-map";
import { UnsavedContext, UnsavedDialog } from "./applications/unsaved";
import { useBackButton } from "./applications/use-back-button";
import { useNow } from "./applications/use-now";
import { WaitingPage } from "./applications/waiting-page";
import { Icon } from "./icons";

type ListState =
  | { kind: "loading" }
  | { kind: "loaded"; items: JobApplication[] }
  | { kind: "hostBusy" }
  | { kind: "error"; message: string };

// What is open beside the list: one application, or the form for a new one.
type Panel = { kind: "new" } | { kind: "application"; id: number };

const NONE: JobApplication[] = [];

// The heights of the rows, for the stylesheet. The curve of the map is worked out from the same numbers.
const SIZES = Object.fromEntries(
  Object.entries({ wide: WIDE_SIZES, narrow: NARROW_SIZES }).flatMap(([name, sizes]) => [
    [`--${name}-heading`, `${sizes.heading}px`],
    [`--${name}-row`, `${sizes.row}px`],
    [`--${name}-closed-row`, `${sizes.closedRow}px`],
    [`--${name}-gap`, `${sizes.gap}px`],
  ]),
) as CSSProperties;

// The server's order: newest date first, then newest record.
function sorted(items: JobApplication[]): JobApplication[] {
  return [...items].sort((a, b) => b.dateApplied.localeCompare(a.dateApplied) || b.id - a.id);
}

function withStatus(items: JobApplication[], move: { id: number; status: ApplicationStatus }): JobApplication[] {
  return items.map((item) => (item.id === move.id ? { ...item, status: move.status } : item));
}

export function ApplicationsSection({ onSignedOut }: { onSignedOut: () => void }) {
  const [list, setList] = useState<ListState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [panel, setPanel] = useState<(Panel & { slideIn: boolean }) | null>(null);
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState<NoticeContent | null>(null);
  const [freshId, setFreshId] = useState<number | null>(null); // just added or moved
  const now = useNow();

  // The list on screen can be ahead of the server by a status change that is still being saved. React drops
  // the change by itself when the save is over, and what the server said takes its place.
  const saved = list.kind === "loaded" ? list.items : NONE;
  const [items, showMove] = useOptimistic(saved, withStatus);

  // What the server last said about each application. A save sends every field, so it has to start from here.
  const newest = useRef(new Map<number, JobApplication>());
  const [inOrder] = useState(createSaveQueue);

  useEffect(() => {
    const controller = new AbortController();
    fetchJobApplications(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      if (result.kind === "ok") {
        newest.current = new Map(result.data.map((item) => [item.id, item]));
        setList({ kind: "loaded", items: result.data });
      } else if (result.kind === "unauthorized") onSignedOut();
      else if (isHostBusy(result.status)) setList({ kind: "hostBusy" });
      else setList({ kind: "error", message: result.message });
    });
    return () => controller.abort();
  }, [attempt, onSignedOut]);

  function retry() {
    setList({ kind: "loading" });
    setAttempt((n) => n + 1);
  }

  // The list is updated from the server's answer, which saves a second request.
  function change(update: (items: JobApplication[]) => JobApplication[]) {
    setList((current) =>
      current.kind === "loaded" ? { kind: "loaded", items: sorted(update(current.items)) } : current,
    );
  }

  function changeOne(id: number, update: (application: JobApplication) => JobApplication) {
    change((all) => all.map((item) => (item.id === id ? update(item) : item)));
  }

  function update(id: number, input: () => ApplicationInput) {
    return inOrder(id, async () => {
      const result = await updateApplication(id, input());
      if (result.kind === "ok") newest.current.set(id, result.data);
      return result;
    });
  }

  // Takes over what was saved, except the stages and documents. Those are saved by themselves, and one that
  // was added while this save was on its way is not in its answer.
  function takeOver(answer: JobApplication) {
    changeOne(answer.id, ({ interviewStages, documents }) => ({ ...answer, interviewStages, documents }));
  }

  // ---- Where the keyboard goes ----------------------------------------------------------------------

  const pageRef = useRef<HTMLDivElement>(null);
  const rowOf = (id: number) => pageRef.current?.querySelector<HTMLElement>(`[data-application="${id}"]`);

  // Something to do as soon as the page has been drawn again.
  const afterDrawing = useRef<(() => void) | null>(null);
  useEffect(() => {
    afterDrawing.current?.();
    afterDrawing.current = null;
  });

  // A row that moves to another group is made anew there, and the keyboard is dropped with the old one. When
  // that has happened, this puts it back on the status of the row.
  const following = useRef<number | null>(null);
  useEffect(() => {
    if (following.current === null || document.activeElement !== document.body) return;
    rowOf(following.current)?.querySelector("select")?.focus({ preventScroll: true });
    following.current = null;
  });
  const followIfFocused = (id: number) => {
    following.current = rowOf(id)?.contains(document.activeElement) ? id : null;
  };

  // ---- What is open beside the list ----------------------------------------------------------------

  // Forms report here whether they hold text that is not saved.
  const unsaved = useRef(false);
  const reportUnsaved = useCallback((value: boolean) => {
    unsaved.current = value;
  }, []);
  // What they were about to do when the page had to ask about that text first.
  const [heldBack, setHeldBack] = useState<{ go: () => void } | null>(null);

  function unlessUnsaved(go: () => void) {
    if (unsaved.current) setHeldBack({ go });
    else go();
  }

  const cameFrom = useRef<Element | null>(null);

  const { addStep, removeStep } = useBackButton(() => {
    if (unsaved.current) addStep(); // they are still here until they have answered
    unlessUnsaved(closePanel);
  });

  function openPanel(next: Panel) {
    const isOpen =
      next.kind === "new" ? panel?.kind === "new" : panel?.kind === "application" && panel.id === next.id;
    if (isOpen) return;
    const focused = document.activeElement;
    unlessUnsaved(() => {
      if (panel === null) {
        cameFrom.current = focused === document.body ? null : focused;
        addStep();
      }
      setPanel({ ...next, slideIn: panel === null });
    });
  }

  function closePanel() {
    const id = panel?.kind === "application" ? panel.id : null;
    afterDrawing.current = () => {
      // Back to where they came from. That can be gone: a row moves when its status changes.
      const back = cameFrom.current?.isConnected
        ? cameFrom.current
        : id !== null && rowOf(id)?.querySelector("button");
      if (back instanceof HTMLElement) back.focus({ preventScroll: true });
      else pageRef.current?.focus({ preventScroll: true });
    };
    setPanel(null);
    removeStep();
  }

  // A save can take a while, and by then they may have opened something else, which has to stay.
  const panelNow = useRef(panel);
  useEffect(() => {
    panelNow.current = panel;
  }, [panel]);

  // ---- Saving ----------------------------------------------------------------------------------------

  function whyNot(result: Exclude<SaveResult<unknown>, { kind: "ok" }>): string | null {
    if (result.kind === "unauthorized") {
      onSignedOut();
      return null;
    }
    if (result.kind === "gone") return "That application no longer exists. Reload the page.";
    return result.message;
  }

  async function add(input: ApplicationInput): Promise<string | null> {
    const result = await createApplication(input);
    if (result.kind !== "ok") return whyNot(result);

    const { id } = result.data;
    newest.current.set(id, result.data);
    change((all) => [...all, result.data]);
    setFreshId(id);
    if (panelNow.current?.kind === "new") {
      setPanel(null);
      removeStep();
      setSearch(""); // it might hide the new one
      afterDrawing.current = () => {
        rowOf(id)?.scrollIntoView({ block: "center" });
        rowOf(id)?.querySelector("button")?.focus({ preventScroll: true });
      };
    }
    return null;
  }

  async function save(id: number, input: ApplicationInput): Promise<string | null> {
    const result = await update(id, () => input);
    if (result.kind !== "ok") return whyNot(result);
    takeOver(result.data);
    return null;
  }

  async function remove(id: number): Promise<string | null> {
    const result = await inOrder(id, () => deleteApplication(id));
    // "gone" means it was already deleted, which is what was asked for.
    if (result.kind !== "ok" && result.kind !== "gone") return whyNot(result);
    change((all) => all.filter((item) => item.id !== id));
    setNotice((current) => (current?.id === id ? null : current));
    if (panelNow.current?.kind === "application" && panelNow.current.id === id) closePanel();
    return null;
  }

  // The row moves to its new group at once. If saving fails, it goes back and the notice says why.
  function move(id: number, status: ApplicationStatus) {
    const before = items.find((item) => item.id === id);
    if (!before || before.status === status) return;
    const { company, status: from } = before;
    const undoing = notice?.kind === "moved" && notice.id === id && notice.from === status;

    setNotice(undoing ? null : { kind: "moved", id, company, from, to: status });
    setFreshId(id);
    // "Undo" is gone with the notice, so the keyboard goes to the row as well.
    if (undoing) following.current = id;
    else followIfFocused(id);

    startTransition(async () => {
      showMove({ id, status });
      const result = await update(id, () => ({ ...asInput(newest.current.get(id)!), status }));

      // After waiting, React no longer knows that this belongs to the same change.
      startTransition(() => {
        followIfFocused(id);
        if (result.kind === "ok") takeOver(result.data);
        else {
          const message = whyNot(result);
          if (message !== null) setNotice({ kind: "failed", id, company, to: status, message });
        }
      });
    });
  }

  // ---- The page --------------------------------------------------------------------------------------

  if (list.kind !== "loaded") {
    return (
      <>
        <WaitingPage loading={list.kind === "loading"} message={<ListProblem list={list} onRetry={retry} />} />
        <BottomBar view="applications" />
      </>
    );
  }

  const groups = groupApplications(items.filter((item) => matchesSearch(item, search)));
  const found = groups.some((group) => group.applications.length > 0);
  const inPanel = panel?.kind === "application" ? items.find((item) => item.id === panel.id) : undefined;
  const openNew = () => openPanel({ kind: "new" });
  const open = (id: number) => openPanel({ kind: "application", id });
  const close = () => unlessUnsaved(closePanel);

  return (
    <UnsavedContext value={reportUnsaved}>
      <div ref={pageRef} tabIndex={-1} className={`${styles.page} @container outline-none`} style={SIZES}>
        {items.length === 0 ? (
          <FirstApplication onAdd={openNew} />
        ) : (
          <>
            <Opening
              applications={items}
              now={now}
              search={search}
              onSearch={setSearch}
              onAdd={openNew}
              onOpen={open}
            />
            <StatusMap
              applications={items}
              shown={groups}
              next={upcomingInterviews(items, now)[0]}
              onAdd={openNew}
              onOpen={open}
            />
            <div className={appColumn}>
              <div className={styles.list}>
                {found ? (
                  <ApplicationGroups
                    groups={groups}
                    now={now}
                    openId={inPanel?.id ?? null}
                    freshId={freshId}
                    onOpen={open}
                    onMove={(application, status) => move(application.id, status)}
                  />
                ) : (
                  <p className="px-3 pt-16 text-muted">No applications match “{search.trim()}”.</p>
                )}
              </div>
            </div>
            <SoFar applications={items} now={now} />
          </>
        )}
      </div>

      {panel?.kind === "new" && (
        <NewApplicationPanel slideIn={panel.slideIn} onSave={add} onCancel={closePanel} onClose={close} />
      )}
      {panel && inPanel && (
        <ApplicationPanel
          key={inPanel.id}
          application={inPanel}
          now={now}
          slideIn={panel.slideIn}
          onMove={(status) => move(inPanel.id, status)}
          onSave={(input) => save(inPanel.id, input)}
          onDelete={() => remove(inPanel.id)}
          onChange={(update) => changeOne(inPanel.id, update)}
          onSignedOut={onSignedOut}
          onClose={close}
        />
      )}

      <BottomBar view="applications">
        <button
          type="button"
          aria-label="Add application"
          onClick={openNew}
          className="pointer-events-auto grid size-14 shrink-0 cursor-pointer place-items-center rounded-full bg-primary text-on-primary shadow-popover"
        >
          <Icon name="plus" className="size-5" />
        </button>
      </BottomBar>

      <Notice
        content={notice}
        onMove={move}
        onDismiss={() => {
          following.current = notice?.id ?? null;
          setNotice(null);
        }}
      />

      {heldBack && (
        <UnsavedDialog
          onKeep={() => setHeldBack(null)}
          onDiscard={() => {
            setHeldBack(null);
            heldBack.go();
          }}
        />
      )}
    </UnsavedContext>
  );
}

function asInput({ company, roleTitle, status, dateApplied, notes }: JobApplication): ApplicationInput {
  return { company, roleTitle, status, dateApplied, notes };
}

function ListProblem({ list, onRetry }: { list: Exclude<ListState, { kind: "loaded" }>; onRetry: () => void }) {
  if (list.kind === "loading") {
    return (
      <p role="status" className="sr-only">
        Loading applications...
      </p>
    );
  }
  if (list.kind === "hostBusy") {
    return (
      <p role="alert" className="max-w-[60ch]">
        Could not load your applications. The free host is limiting requests right now. Please wait a few minutes, then
        reload this page.
      </p>
    );
  }
  return (
    <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <p>Could not load your applications. {list.message}</p>
      <button type="button" onClick={onRetry} className={`${outlineButton} ${regularButton}`}>
        Retry
      </button>
    </div>
  );
}

// What someone sees who has not added anything yet.
function FirstApplication({ onAdd }: { onAdd: () => void }) {
  return (
    <div className={`${appColumn} pt-0.5 pb-28 wide:pt-3.5 low:wide:pt-1.5`}>
      <div className="flex">
        <PageTitle />
      </div>
      <section
        aria-labelledby="first-application"
        className="mt-2.5 rounded-[14px] bg-brand px-5.5 pt-7.5 pb-8 text-on-brand wide:mt-5.5 wide:px-10 wide:pt-11 wide:pb-11.5"
      >
        <h2
          id="first-application"
          className="text-[27px] leading-8 font-semibold tracking-[-0.03em] text-balance wide:text-[32px] wide:leading-[38px]"
        >
          Add your first application
        </h2>
        <p className="mt-2.5 max-w-[46ch] text-[17px] leading-[26px] text-pretty text-on-brand-muted">
          Start with one you have already sent. A company and a role are enough. Interviews, notes and documents can
          follow later.
        </p>
        <button
          type="button"
          onClick={onAdd}
          className={`${largeButton} mt-6 inline-flex cursor-pointer items-center gap-2 bg-on-brand font-medium text-brand-ink hover:opacity-90 focus-visible:outline-on-brand`}
        >
          <Icon name="plus" />
          Add application
        </button>
      </section>
    </div>
  );
}
