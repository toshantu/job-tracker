import type { CSSProperties } from "react";
import { soFar } from "@/lib/application-view";
import type { JobApplication } from "@/lib/api";
import { longDay } from "@/lib/dates";
import { appColumn } from "../app-frame";
import styles from "./applications.module.css";

// What all the applications have led to, at the end of the page.
export function SoFar({ applications, now }: { applications: JobApplication[]; now: Date }) {
  const { sent, heardBack, interviewed, offers, since } = soFar(applications, now);
  if (sent === 0 || since === null) return null;

  const figures = [
    { label: "Sent", count: sent },
    { label: "Heard back", count: heardBack },
    { label: "Interviewed", count: interviewed },
    { label: "Offers", count: offers },
  ];

  return (
    <section
      aria-labelledby="so-far"
      className={`${styles.soFar} mt-11 border-t border-line bg-surface pt-10 pb-32 wide:mt-16 wide:pt-15 sm:pb-21`}
    >
      <div
        className={`${appColumn} grid items-start gap-x-10 gap-y-5.5 wide:grid-cols-[minmax(0,1fr)_minmax(0,1.85fr)]`}
      >
        <div>
          <h2
            id="so-far"
            className="text-[28px] leading-[34px] font-semibold tracking-[-0.03em] wide:text-[32px] wide:leading-[38px]"
          >
            So far
          </h2>
          <p className="mt-2 max-w-[34ch] text-pretty text-muted narrow:text-base narrow:leading-[23px]">
            Since your first application on {longDay(since, now)}.
          </p>
        </div>
        <ul className="grid gap-3">
          {figures.map(({ label, count }, position) => (
            <li
              key={label}
              className={`${styles.figure} grid grid-cols-[92px_minmax(0,1fr)] items-center gap-3 wide:grid-cols-[104px_minmax(0,1fr)] wide:gap-4`}
              // The position sets when this one starts to draw, so that they draw one after another.
              style={{ "--position": position, "--count": count } as CSSProperties}
            >
              <span>{label}</span>
              <span className="flex items-center gap-3 font-medium">
                <span
                  aria-hidden="true"
                  className={`${styles.line} h-[30px] rounded bg-brand`}
                  style={{ width: `${(92 * count) / sent}%` }}
                />
                <span className={styles.count}>
                  <span>{count}</span>
                </span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
