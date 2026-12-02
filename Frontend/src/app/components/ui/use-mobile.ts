import * as React from "react";

const MOBILE_BREAKPOINT = 768;

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(
    // Right on the first draw, so a phone never flashes the computer layout.
    () => (typeof window === "undefined" ? undefined : window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px), (max-height: 500px) and (max-width: 950px)`).matches),
  );

  React.useEffect(() => {
    // A phone turned sideways is wider than the breakpoint but still a phone: short and touch-operated.
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px), (max-height: 500px) and (max-width: 950px)`);
    const onChange = () => {
      setIsMobile(mql.matches);
    };
    mql.addEventListener("change", onChange);
    setIsMobile(mql.matches);
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return !!isMobile;
}
