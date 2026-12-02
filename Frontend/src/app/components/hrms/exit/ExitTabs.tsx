import { NavLink, useSearchParams } from "react-router";

const TABS = [
  { to: "/hrms/exit", label: "Overview", end: true },
  { to: "/hrms/exit/checklist", label: "Checklist" },
  { to: "/hrms/exit/interview", label: "Interview" },
  { to: "/hrms/exit/handover", label: "Handover" },
];

/** The four parts of an exit, as one bar. No Dues and Full & Final are finance's own screens. */
export default function ExitTabs() {
  const emp = useSearchParams()[0].get("emp");
  return (
    <nav aria-label="Exit" className="mb-4 grid grid-cols-4 gap-1 rounded-field border border-border bg-muted/40 p-1 md:flex md:w-fit">
      {TABS.map((t) => (
        <NavLink key={t.to} to={`${t.to}${emp ? `?emp=${encodeURIComponent(emp)}` : ""}`} end={t.end}
          className={({ isActive }) => `flex min-h-10 items-center justify-center rounded-field px-2 text-center text-label font-semibold md:px-4 ${isActive ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground"}`}>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}
