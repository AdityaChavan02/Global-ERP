import { useState } from "react";
import { getCurrentUser, hasArea } from "../../utils/auth";
import TeamReviews from "./TeamReviews";
import PerformanceHrms from "./PerformanceHrms";

/** One place for reviews: this month's team review and the yearly performance review. */
export default function ReviewsHrms() {
  const canTeam = hasArea(getCurrentUser(), "performance");
  const [tab, setTab] = useState<"month" | "year">("month");
  const pill = (key: "month" | "year", label: string) => (
    <button type="button" onClick={() => setTab(key)} aria-pressed={tab === key}
      className={`h-9 rounded-full px-4 text-label font-semibold ${tab === key ? "bg-primary text-primary-foreground" : "border border-border text-foreground"}`}>
      {label}
    </button>
  );
  return (
    <div>
      {canTeam && <div className="flex gap-2 px-4 pt-3">{pill("month", "This month")}{pill("year", "Yearly")}</div>}
      {canTeam && tab === "month" ? <TeamReviews /> : <PerformanceHrms />}
    </div>
  );
}
