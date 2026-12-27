import type { CSSProperties } from "react";
import type { JobApplication } from "@/lib/api";
import {
  stagesInOrder,
  upcomingInterviews,
  waitingItems,
  type Interview,
  type WaitingItem,
} from "@/lib/application-view";
import { longTime, relativeDay } from "@/lib/dates";
import { primaryButton, regularButton } from "@/lib/ui";
import { appColumn } from "../app-frame";
import { Icon } from "../icons";
import styles from "./applications.module.css";
import { stageKind } from "./stage-kind";
import { groupId } from "./status-map";

interface OpeningProps {
  applications: JobApplication[];
  now: Date;
  search: string;
  onSearch: (search: string) => void;
  onAdd: () => void;
  onOpen: (id: number) => void;
}

// The top of the page: the next interview, and what else is waiting for an answer.
export function Opening({ applications, now, search, onSearch, onAdd, onOpen }: OpeningProps) {
  const next = upcomingInterviews(applications, now)[0];
  const waiting = waitingItems(applications, now);
  // While someone searches, the matches come right under the search field.
  const searching = search.trim() !== "";

  return (
    <section aria-label="Overview" className={`${appColumn} ${styles.opening} pt-0.5 wide:pt-3.5 low:wide:pt-1.5`}>
      <div className={`${styles.title} flex items-center wide:gap-3`}>
        <PageTitle />
        <label className={`${styles.search} text-muted`}>
          <Icon name="search" />
          <span className="sr-only">Search applications</span>
          <input
            type="search"
            value={search}
            placeholder="Search company or role"
            onChange={(event) => onSearch(event.target.value)}
            className="w-full min-w-0 text-ellipsis text-foreground outline-none placeholder:text-muted narrow:text-base"
          />
        </label>
        <button type="button" onClick={onAdd} className={`${primaryButton} ${regularButton} narrow:hidden`}>
          <Icon name="plus" />
          Add application
        </button>
      </div>

      {!searching && (next || waiting.length > 0) && (
        <div
          className={`mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-x-7 gap-y-2 wide:mt-5.5 full:gap-x-10 low:wide:mt-3.5 ${
            next && waiting.length > 0
              ? "wide:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] full:grid-cols-[minmax(0,1.85fr)_minmax(0,1fr)]"
              : ""
          }`}
        >
          {next && <NextInterview interview={next} now={now} onOpen={() => onOpen(next.application.id)} />}
          {waiting.length > 0 && <Waiting items={waiting} inRow={!next} onOpen={onOpen} />}
        </div>
      )}
    </section>
  );
}

export function PageTitle() {
  return (
    <h1 className="min-w-0 flex-1 overflow-hidden text-[clamp(25px,7.9cqw,30px)] leading-10 font-semibold tracking-[-0.034em] whitespace-nowrap wide:flex-[1_0_auto] wide:text-[40px] wide:leading-[46px] low:wide:text-[32px] low:wide:leading-10">
      Your applications
    </h1>
  );
}

function NextInterview({ interview, now, onOpen }: { interview: Interview; now: Date; onOpen: () => void }) {
  const { application, stage, at } = interview;
  const steps = [
    { key: 0, name: "Applied", kind: "Applied" },
    ...stagesInOrder(application.interviewStages).map((item) => ({
      key: item.id,
      name: item.stageName,
      kind: stageKind(item),
    })),
  ];
  const inWords = relativeDay(at, now);

  return (
    <button type="button" onClick={onOpen} className={`${styles.next} wrap-anywhere`}>
      <span className="block min-w-0">
        <span className="line-clamp-2 text-[25px] leading-[30px] font-semibold tracking-[-0.026em] text-balance full:text-[28px] full:leading-8 low:full:text-2xl low:full:leading-[29px]">
          {stage.stageName}
        </span>
        <span className="mt-[3px] line-clamp-2 text-base leading-[23px] text-on-brand-muted wide:line-clamp-1 low:full:text-[15px] low:full:leading-[21px]">
          {application.company}, {application.roleTitle}
        </span>
      </span>
      <span className="mt-2.5 flex flex-wrap gap-x-2 text-base leading-[23px] whitespace-nowrap full:mt-0 full:block full:pt-[5px] full:text-right low:full:text-[15px] low:full:leading-[21px]">
        <span className="font-medium full:block">{longTime(at, now)}</span>
        <span className="text-on-brand-muted">{inWords[0].toUpperCase() + inWords.slice(1)}</span>
      </span>
      {/* The details say all of this in words, so here it is only a picture. */}
      <span aria-hidden="true" className={styles.steps} style={{ "--steps": steps.length - 1 } as CSSProperties}>
        {steps.map((step, i) => {
          const reached = ["Passed", "Booked"].includes(steps[i + 1]?.kind);
          return (
            <span key={step.key} data-kind={step.kind} data-reached={reached || undefined}>
              {/* With many stages there is no room for their names. */}
              {steps.length <= 6 && step.name}
            </span>
          );
        })}
      </span>
    </button>
  );
}

function Waiting({
  items,
  inRow,
  onOpen,
}: {
  items: WaitingItem[];
  inRow: boolean; // with no interview to come there is no card beside them
  onOpen: (id: number) => void;
}) {
  const look =
    "block w-full cursor-pointer text-left font-medium wrap-anywhere hover:underline hover:underline-offset-3";

  return (
    <ul
      aria-label="Waiting for you"
      className={`${styles.waiting} grid content-stretch border-line wide:border-t ${inRow ? "wide:auto-cols-fr wide:grid-flow-col wide:gap-x-7" : ""}`}
    >
      {items.map(({ text, detail, target }) => {
        const words = (
          <>
            {text}
            <span className="block truncate text-sm leading-[19px] font-normal text-muted narrow:hidden">{detail}</span>
          </>
        );
        return (
          <li key={text} className="grid items-center border-b border-line">
            {"application" in target ? (
              <button type="button" onClick={() => onOpen(target.application)} className={look}>
                {words}
              </button>
            ) : (
              <a href={`#${groupId(target.group)}`} className={look}>
                {words}
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}
