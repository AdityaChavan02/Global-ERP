import { useEffect } from "react";
import { useNavigate } from "react-router";

/** Swipe from the left edge of the screen towards the right to go back, as phone apps do. */
export function useSwipeBack(enabled: boolean) {
  const navigate = useNavigate();
  useEffect(() => {
    if (!enabled) return;
    let from: { x: number; y: number } | null = null;
    const start = (e: TouchEvent) => {
      const t = e.touches[0];
      from = e.touches.length === 1 && t.clientX <= 32 ? { x: t.clientX, y: t.clientY } : null;
    };
    const end = (e: TouchEvent) => {
      if (!from) return;
      const t = e.changedTouches[0];
      if (t.clientX - from.x > 80 && Math.abs(t.clientY - from.y) < 60 && window.history.state?.idx > 0) navigate(-1);
      from = null;
    };
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("touchend", end, { passive: true });
    return () => {
      window.removeEventListener("touchstart", start);
      window.removeEventListener("touchend", end);
    };
  }, [enabled, navigate]);
}
