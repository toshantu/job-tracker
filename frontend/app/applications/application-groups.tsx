import type { ApplicationStatus, JobApplication } from "@/lib/api";
import { nextStep, stagesInOrder, type Group, type GroupName } from "@/lib/application-view";
import { dayToDate, shortDay } from "@/lib/dates";
import { StageTrack, type TrackStage } from "../stages";
import mark from "../status-mark.module.css";
import { StatusSelect } from "../status-select";
import styles from "./applications.module.css";
import { stageKind } from "./stage-kind";
import { GROUP_MARKS, groupId } from "./status-map";

interface ApplicationGroupsProps {
  groups: Group[];
  now: Date;
  openId: number | null; // whose details are open
  freshId: number | null; // just added or moved, so it lights up for a moment
  onOpen: (id: number) => void;
  onMove: (application: JobApplication, status: ApplicationStatus) => void;
}

// The list, one table for each status. The headings stay in view while their group scrolls past.
export function ApplicationGroups({ groups, ...rows }: ApplicationGroupsProps) {
  return groups
    .filter((group) => group.applications.length > 0)
    .map((group) => (
      <section key={group.name} id={groupId(group.name)} className={styles.group}>
        <h2 id={`${groupId(group.name)}-heading`} className={styles.heading}>
          <span className={`${mark.mark} ${mark[GROUP_MARKS[group.name]]} flex h-full items-center gap-[9px]`}>
            {group.name}
            <span className="font-normal text-muted">{group.applications.length}</span>
          </span>
        </h2>
        <GroupTable group={group} {...rows} />
      </section>
    ));
}

const THIRD_COLUMN: Record<GroupName, string> = {
  Offer: "Next step",
  Interviewing: "Next step",
  Applied: "Next step",
  Wishlist: "Notes",
  Closed: "Last step",
};

function GroupTable({ group, now, openId, freshId, onOpen, onMove }: { group: Group } & Omit<ApplicationGroupsProps, "groups">) {
  const { name, applications } = group;
  // A column that is empty all the way down keeps its place, but does not need its name shown.
  const anyInterviews = applications.some((application) => application.interviewStages.length > 0);
  const column = "pr-3 text-left font-normal";

  return (
    <table aria-labelledby={`${groupId(name)}-heading`} className={styles.table}>
      <thead className="text-sm text-muted narrow:hidden">
        <tr>
          <th scope="col" className={`${column} w-[44%] roomy:w-[35%]`}>
            <span className="sr-only">Company and role</span>
          </th>
          <th scope="col" className={`${column} w-[24%] roomy:w-[16%]`}>
            Status
          </th>
          <th scope="col" className={`${column} hidden w-[13%] roomy:table-cell`}>
            <span className={anyInterviews ? "" : "sr-only"}>Interviews</span>
          </th>
          <th scope="col" className={`${column} w-[32%] roomy:w-[26%]`}>
            {THIRD_COLUMN[name]}
          </th>
          <th scope="col" className="hidden w-[10%] pr-3 text-right font-normal roomy:table-cell">
            <span className={name === "Wishlist" ? "sr-only" : ""}>Applied</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {applications.map((application) => (
          <Row
            key={application.id}
            application={application}
            now={now}
            open={application.id === openId}
            fresh={application.id === freshId}
            onOpen={() => onOpen(application.id)}
            onMove={(status) => onMove(application, status)}
          />
        ))}
      </tbody>
    </table>
  );
}

interface RowProps {
  application: JobApplication;
  now: Date;
  open: boolean;
  fresh: boolean;
  onOpen: () => void;
  onMove: (status: ApplicationStatus) => void;
}

function Row({ application, now, open, fresh, onOpen, onMove }: RowProps) {
  const next = nextStep(application, now);
  const tone = next.tone === "late" ? "text-warning" : next.tone === "quiet" ? "text-muted" : "";
  const closed = ["Accepted", "Rejected", "Withdrawn"].includes(application.status);
  const stages: TrackStage[] = stagesInOrder(application.interviewStages).map((stage) => ({
    key: stage.id,
    kind: stageKind(stage),
    words: `${stage.stageName}, ${stage.outcome.toLowerCase()}`,
  }));

  return (
    // The button is what the keyboard uses. The whole row takes a click too, as a larger target.
    <tr
      data-application={application.id}
      data-closed={closed || undefined}
      data-open={open || undefined}
      data-fresh={fresh || undefined}
      onClick={onOpen}
      className={`${styles.row} ${open ? "bg-selected" : "hover:bg-hover"}`}
    >
      <th scope="row" className="text-left font-normal wide:pr-3 wide:pl-3">
        <button type="button" aria-expanded={open} className={styles.opener}>
          <span className="truncate font-medium">{application.company}</span>
          <span className="truncate text-muted wide:text-sm wide:leading-[19px]">{application.roleTitle}</span>
          {/* On a phone the row is a single cell, and these two lines take the place of the other columns. */}
          <span className={`${styles.corner} wide:hidden`}>
            {closed ? (
              <span className={`${mark.mark} ${mark[application.status]} flex items-center gap-2 text-muted`}>
                {application.status}
              </span>
            ) : (
              stages.length > 0 && <StageTrack stages={stages} />
            )}
          </span>
          {!closed && <span className={`truncate wide:hidden ${tone}`}>{next.inOneLine}</span>}
        </button>
      </th>
      {/* Changing the status is not opening the row. */}
      <td className="pr-3 narrow:hidden" onClick={(event) => event.stopPropagation()}>
        <StatusSelect status={application.status} onChange={onMove} label={`Status of ${application.company}`} />
      </td>
      <td className="hidden pr-3 roomy:table-cell">
        <StageTrack stages={stages} />
      </td>
      <td className="pr-3 narrow:hidden">
        <span className={`block truncate ${tone}`}>{next.text}</span>
        {next.detail && <span className="block truncate text-sm leading-[19px] text-muted">{next.detail}</span>}
      </td>
      <td className="hidden pr-3 text-right text-muted roomy:table-cell">
        {application.status !== "Wishlist" && shortDay(dayToDate(application.dateApplied), now)}
      </td>
    </tr>
  );
}
