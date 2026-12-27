import type { CSSProperties } from "react";
import { groupApplications, type Group, type GroupName, type Interview } from "@/lib/application-view";
import type { ApplicationStatus, JobApplication } from "@/lib/api";
import { clock, weekday } from "@/lib/dates";
import { mapCurve, mapShares, NARROW_SIZES, WIDE_SIZES } from "@/lib/status-map";
import { primaryButton } from "@/lib/ui";
import { appColumn } from "../app-frame";
import { Icon, Logo } from "../icons";
import mark from "../status-mark.module.css";
import styles from "./applications.module.css";

// "Closed" is not a status of its own, so it borrows the most neutral of its three marks.
export const GROUP_MARKS: Record<GroupName, ApplicationStatus> = {
  Offer: "Offer",
  Interviewing: "Interviewing",
  Applied: "Applied",
  Wishlist: "Wishlist",
  Closed: "Withdrawn",
};

export const groupId = (name: GroupName) => `status-${name.toLowerCase()}`;

interface StatusMapProps {
  applications: JobApplication[]; // all of them: a search does not change how long the parts are
  shown: Group[]; // what the list shows now
  next: Interview | undefined;
  onAdd: () => void;
  onOpen: (id: number) => void;
}

// The bar above the list. It stays at the top of the screen, and once the opening has scrolled away, what
// the opening offered folds into it: the way back up, the next interview, and Add.
export function StatusMap({ applications, shown, next, onAdd, onOpen }: StatusMapProps) {
  const shares = mapShares(groupApplications(applications).map((group) => group.applications.length));
  const counts = shown.map((group) => group.applications.length);

  const measures = {
    "--parts": shares.map((share) => `minmax(0, ${share.toFixed(4)}fr)`).join(" "),
    "--wide-curve": mapCurve(counts, shares, WIDE_SIZES),
    "--narrow-curve": mapCurve(counts, shares, NARROW_SIZES),
  } as CSSProperties;

  return (
    <div className={styles.bar}>
      <div className={`${appColumn} h-full`}>
        <div className={styles.fold} data-interview={next ? "" : undefined} style={measures}>
          <a href="#applications" aria-label="Back to the top" className={styles.home}>
            <Logo />
          </a>
          <nav aria-label="Go to a status" className={styles.map}>
            <div className={styles.parts}>
              {shown.map((group) => (
                <Part key={group.name} group={group} />
              ))}
            </div>
            {/* The same parts in full strength. The stylesheet cuts out all but the stretch on screen. */}
            {counts.some((count) => count > 0) && (
              <div aria-hidden="true" className={`${styles.parts} ${styles.lit}`}>
                {shown.map((group) => (
                  <Part key={group.name} group={group} asLink={false} />
                ))}
              </div>
            )}
          </nav>
          <div className={styles.extras}>
            {next && (
              <button type="button" onClick={() => onOpen(next.application.id)} className={styles.chip}>
                <span>
                  {weekday(next.at)} {clock(next.at)}
                </span>{" "}
                <span className={styles.chipName}>{next.application.company}</span>
              </button>
            )}
            <button type="button" onClick={onAdd} className={`${primaryButton} ${styles.add}`}>
              <Icon name="plus" />
              <span>Add</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Part({ group, asLink = true }: { group: Group; asLink?: boolean }) {
  const count = group.applications.length;
  const look = `${styles.part} ${mark.mark} ${mark[GROUP_MARKS[group.name]]}`;
  const words = (
    <>
      <span className={styles.name}>{group.name}</span> <span>{count}</span>
    </>
  );

  // An empty status has no place in the list to go to.
  if (!asLink || count === 0) return <span className={look}>{words}</span>;
  return (
    <a href={`#${groupId(group.name)}`} className={look}>
      {words}
    </a>
  );
}
