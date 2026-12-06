import { useEffect } from "react";

/**
 * On a phone a table row reads as a short card: the name, its status and two key facts. A tap opens the rest, each value
 * with its column name. This marks the cells; styles/mobile.css does the layout. Wide grids (a month of days) keep
 * scrolling sideways instead.
 */

const NAME = /name|actor|employee|person|title|subject|asset|item|device|contractor|vendor|candidate|position|role|designation required|document|policy|course|training/i;
const NUMBER_ONLY = /^(emp\.? ?(no|code|id|number)\.?|empno|code|id|sr\.? ?no\.?|#|no\.)$/i;
const STATUS = /status|stage|state|decision|result/i;
/** A number, an amount or a date: meaningless without its column name. */
const BARE = /^[-+\s]*(₹|rs\.?|inr)?\s*\d[\d\s.,:/%-]*$|^\d{1,2}[ -][a-z]{3,9}([ -]\d{2,4})?$|^(yes|no|-)$/i;

/** Which columns stay visible while the card is closed. */
function summaryColumns(heads: string[]) {
  const named = heads.map((h, i) => ({ h, i })).filter((x) => x.h);
  const title = (named.find((x) => /^actor$/i.test(x.h)) ?? named.find((x) => NAME.test(x.h) && !NUMBER_ONLY.test(x.h)) ?? named.find((x) => !NUMBER_ONLY.test(x.h)) ?? named[0])?.i;
  const status = named.find((x) => STATUS.test(x.h) && x.i !== title)?.i;
  const facts = named.filter((x) => x.i !== title && x.i !== status && !NUMBER_ONLY.test(x.h)).slice(0, status === undefined ? 3 : 2).map((x) => x.i);
  return { title, status, facts };
}

/** `root` is the page element held in state, so a page that mounts after the first render (sign-in, refresh) is still marked. */
export function useMobileTables(root: HTMLElement | null, enabled: boolean, key: string) {
  useEffect(() => {
    if (!enabled || !root) return;
    const mark = (el: Element, name: string, value: string | null) => {
      if (value === null) { if (el.hasAttribute(name)) el.removeAttribute(name); }
      else if (el.getAttribute(name) !== value) el.setAttribute(name, value);
    };
    const label = () => {
      root.querySelectorAll("table").forEach((table) => {
        const heads = Array.from(table.querySelectorAll("thead tr:last-child > *")).map((h) => h.textContent?.trim() ?? "");
        if (heads.length < 2 || heads.length > 16) return;
        table.classList.add("m-cards");
        const compact = heads.filter(Boolean).length >= 5 && !table.hasAttribute("data-m-full");
        const pick = summaryColumns(heads);
        table.querySelectorAll("tbody > tr").forEach((tr) => {
          let wide = false;
          Array.from(tr.children).forEach((td, i) => {
            const cell = td as HTMLTableCellElement;
            if (cell.colSpan > 1) wide = true;
            const text = cell.colSpan > 1 ? "" : heads[i] ?? "";
            mark(td, "data-label", text);
            // Buttons with words on them (Approve, Reject) must be reachable without opening the card.
            const asks = !text && Array.from(td.querySelectorAll("button")).some((b) => (b.textContent?.trim().length ?? 0) > 1);
            mark(td, "data-m-named", compact && pick.facts.includes(i) && BARE.test(td.textContent?.trim() ?? "") ? "" : null);
            mark(td, "data-m", !compact ? null : i === pick.title ? "title" : i === pick.status ? "status" : pick.facts.includes(i) ? "fact" : asks ? "ask" : null);
          });
          tr.classList.toggle("m-compact", compact && !wide);
        });
      });
    };
    const open = (e: Event) => {
      const target = e.target as HTMLElement;
      const row = target.closest("tr.m-compact") as HTMLTableRowElement | null;
      if (!row) return;
      // A row that opens its own details keeps doing so; only its arrow opens the card.
      const onArrow = (e as MouseEvent).clientX > row.getBoundingClientRect().right - 48 && (e as MouseEvent).clientY < row.getBoundingClientRect().top + 56;
      const ownClick = row.classList.contains("cursor-pointer") || row.classList.contains("clickable");
      const control = target.closest("button, a, input, select, textarea, label, [role=combobox], [role=checkbox], [role=switch], [role=menu]");
      if (!onArrow && (control || ownClick)) return;
      row.classList.toggle("m-open");
      if (onArrow) e.stopPropagation();
    };
    label();
    root.addEventListener("click", open, true);
    const watch = new MutationObserver(label);
    watch.observe(root, { childList: true, subtree: true });
    return () => { watch.disconnect(); root.removeEventListener("click", open, true); };
  }, [root, enabled, key]);
}
