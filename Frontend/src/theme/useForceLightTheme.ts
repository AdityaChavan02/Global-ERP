import { useEffect } from "react";

/**
 * Forces the light palette while a public / pre-login page is mounted, then
 * restores whatever the product theme was on unmount. The product keeps its
 * dark/light toggle; pages that call this (Login, the external token forms)
 * always render light regardless of that choice.
 */
export function useForceLightTheme() {
  useEffect(() => {
    const root = document.documentElement;
    const hadDark = root.classList.contains("dark");
    root.classList.remove("dark");
    root.classList.add("light");
    root.style.colorScheme = "light";
    return () => {
      root.classList.remove("light");
      root.style.colorScheme = "";
      if (hadDark) root.classList.add("dark");
    };
  }, []);
}
