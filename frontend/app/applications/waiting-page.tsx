import type { ReactNode } from "react";
import { appColumn } from "../app-frame";
import { PageTitle } from "./opening";

const ROWS = ["w-3/5", "w-2/5", "w-1/2", "w-2/3", "w-2/5", "w-1/2"];
const block = "h-3.5 rounded bg-track";

// The page before there is anything to show. "message" says what it is waiting for, or what went wrong. While
// it loads, grey blocks stand where the next interview and the list will be.
export function WaitingPage({ loading, message }: { loading: boolean; message: ReactNode }) {
  return (
    <div className="@container">
      <div className={`${appColumn} pt-0.5 pb-28 wide:pt-3.5 low:wide:pt-1.5`}>
        <div className="flex">
          <PageTitle />
        </div>
        {loading && (
          <div
            aria-hidden="true"
            className="mt-2.5 grid gap-7 wide:mt-5.5 wide:grid-cols-[1.5fr_1fr] full:grid-cols-[1.85fr_1fr] full:gap-10 low:wide:mt-3.5"
          >
            <div className="h-40 rounded-[14px] bg-track low:h-34" />
            <div className="h-40 rounded-[14px] bg-track narrow:hidden low:h-34" />
          </div>
        )}
        <div className="mt-5.5 min-h-5.5">{message}</div>
        {loading && (
          <ul aria-hidden="true" className="mt-8">
            {ROWS.map((width, i) => (
              <li
                key={i}
                className="grid h-23 grid-cols-[1fr_60px] items-center gap-6 border-b border-line wide:h-15 wide:grid-cols-[35fr_16fr_39fr_10fr]"
              >
                <span className={`${block} ${width}`} />
                <span className={`${block} wide:w-3/4`} />
                <span className={`${block} narrow:hidden ${width}`} />
                <span className={`${block} narrow:hidden`} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
