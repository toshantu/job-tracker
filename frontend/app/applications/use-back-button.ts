import { useEffect, useEffectEvent, useRef } from "react";

const ADDRESS = "#details";

// On a phone the details fill the screen, and people press Back to leave something that does. So opening them
// adds a step to the browser's history, and Back takes it away again. Closing them in any other way has to take
// it away as well, or the next Back would seem to do nothing.
export function useBackButton(onBack: () => void) {
  const step = useRef<"none" | "added" | "leaving">("none");

  const onAddressChange = useEffectEvent(() => {
    if (step.current === "none" || window.location.hash === ADDRESS) return;
    const pressed = step.current === "added";
    step.current = "none";
    window.history.scrollRestoration = "auto";
    if (pressed) onBack();
  });

  useEffect(() => {
    // After a reload the details are closed, but the address is still theirs.
    if (window.location.hash === ADDRESS) window.history.replaceState(null, "", "#applications");

    const listener = () => onAddressChange();
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);

  return {
    addStep() {
      if (window.innerWidth >= 640) return; // beside the list, as in the stylesheet
      step.current = "added";
      // The list has kept its place. Without this, the browser would also undo the scroll to a new application.
      window.history.scrollRestoration = "manual";
      window.location.hash = ADDRESS;
    },
    removeStep() {
      if (step.current !== "added") return;
      step.current = "leaving";
      window.history.back();
    },
  };
}
