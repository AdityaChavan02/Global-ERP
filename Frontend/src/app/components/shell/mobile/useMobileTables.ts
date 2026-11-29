import { RefObject, useEffect } from "react";

/**
 * On a phone a table row reads as a card: each value with its column name. This labels the cells with their headings and
 * marks the table; styles/mobile.css does the layout. Wide grids (a month of days) keep scrolling sideways instead.
 */
export function useMobileTables(ref: RefObject<HTMLElement | null>, enabled: boolean, key: string) {
  useEffect(() => {
    const root = ref.current;
    if (!enabled || !root) return;
    const label = () => {
      root.querySelectorAll("table").forEach((table) => {
        const heads = Array.from(table.querySelectorAll("thead tr:last-child > *")).map((h) => h.textContent?.trim() ?? "");
        if (heads.length < 2 || heads.length > 16) return;
        table.classList.add("m-cards");
        table.querySelectorAll("tbody > tr").forEach((tr) => {
          Array.from(tr.children).forEach((td, i) => {
            const text = (td as HTMLTableCellElement).colSpan > 1 ? "" : heads[i] ?? "";
            if (td.getAttribute("data-label") !== text) td.setAttribute("data-label", text);
          });
        });
      });
    };
    label();
    const watch = new MutationObserver(label);
    watch.observe(root, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, [ref, enabled, key]);
}
