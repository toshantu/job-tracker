"use client";

import type { ApplicationStatus } from "@/lib/api";
import { APPLICATION_STATUSES } from "@/lib/applications-api";
import mark from "./status-mark.module.css";
import styles from "./status-select.module.css";

interface StatusSelectProps {
  status: ApplicationStatus;
  onChange: (status: ApplicationStatus) => void;
  label: string; // for screen readers, for example "Status of Contoso"
}

// A real <select>, so the keyboard, screen readers and phones all work without any code of ours.
export function StatusSelect({ status, onChange, label }: StatusSelectProps) {
  return (
    <span className={`${styles.field} ${mark.mark} ${mark[status]}`}>
      <select
        aria-label={label}
        value={status}
        onChange={(event) => onChange(event.target.value as ApplicationStatus)}
        className={styles.select}
      >
        {APPLICATION_STATUSES.map((option) => (
          <option key={option} className={`${mark.mark} ${mark[option]}`}>
            {option}
          </option>
        ))}
      </select>
    </span>
  );
}
