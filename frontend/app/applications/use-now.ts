import { useEffect, useState } from "react";

// The time the page counts from, for words such as "tomorrow" and "in 2 days". It moves on when someone comes
// back to a tab that was left open, because that is when those words can have become wrong.
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    function moveOn() {
      if (document.visibilityState === "visible") setNow(new Date());
    }
    document.addEventListener("visibilitychange", moveOn);
    return () => document.removeEventListener("visibilitychange", moveOn);
  }, []);

  return now;
}
