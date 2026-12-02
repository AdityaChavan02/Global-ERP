import { useState } from "react";
import { getCurrentUser, hasArea, isSenior } from "../../utils/auth";
import TeamReviews from "./TeamReviews";
import PerformanceHrms from "./PerformanceHrms";
import AllReviews from "./AllReviews";

type Tab = "month" | "year" | "all";

/** One place for reviews: this month's team review, the yearly review, and for senior management every review written. */
export default function ReviewsHrms() {
  const user = getCurrentUser();
  const canTeam = hasArea(user, "performance");
  const senior = isSenior(user);
  const [tab, setTab] = useState<Tab>("month");
  const tabs: [Tab, string][] = [["month", "This month"], ["year", "Yearly"], ...(senior ? ([["all", "All reviews"]] as [Tab, string][]) : [])];
  return (
    <div>
      {canTeam && (
        <div className="flex gap-2 overflow-x-auto px-4 pt-3" role="tablist" aria-label="Reviews">
          {tabs.map(([key, label]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
              className={`h-10 shrink-0 rounded-full px-4 text-label font-semibold ${tab === key ? "bg-primary text-primary-foreground" : "border border-border text-foreground"}`}>
              {label}
            </button>
          ))}
        </div>
      )}
      {canTeam && tab === "month" ? <TeamReviews /> : canTeam && tab === "all" ? <AllReviews /> : <PerformanceHrms />}
    </div>
  );
}
