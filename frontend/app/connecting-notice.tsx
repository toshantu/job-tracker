"use client";

import { useEffect, useState } from "react";
import { Spinner } from "./icons";

// A warm server answers the sign-in check in well under a second, so the longer explanation waits a
// few seconds and a normal page load never flashes it. A sleeping free-tier server takes far longer.
const SLOW_AFTER_MS = 3000;

export function ConnectingNotice({ slowAfterMs = SLOW_AFTER_MS }: { slowAfterMs?: number }) {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), slowAfterMs);
    return () => clearTimeout(timer);
  }, [slowAfterMs]);

  return (
    <p role="status" className="flex items-baseline gap-2.5 text-pretty text-muted">
      <Spinner />
      {slow
        ? "Still connecting. The server may be waking up from sleep (free-tier hosting), so the first request after a while idle can take up to a minute. You can keep this page open."
        : "Connecting to the server..."}
    </p>
  );
}
