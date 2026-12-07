import { useState } from "react";
import { getCurrentUser, hasArea, isSenior } from "../../utils/auth";
import PageContainer from "../shell/PageContainer";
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
  if (!canTeam) return <PerformanceHrms />;
  const tabs: [Tab, string, string][] = [["month", "Monthly reviews", "Your team, one month at a time"], ["year", "Yearly reviews", "The annual appraisal cycle"], ...(senior ? ([["all", "All reviews", "Everything written, by person"]] as [Tab, string, string][]) : [])];
  return (
    <PageContainer title="Reviews">
      <div className="mb-5 flex gap-1 border-b border-border" role="tablist" aria-label="Reviews">
        {tabs.map(([key, label, hint]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}
            className={`-mb-px border-b-2 px-5 py-3 text-left transition-colors ${tab === key ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}>
            <span className="block text-body font-semibold">{label}</span>
            <span className="hidden text-caption font-normal sm:block">{hint}</span>
          </button>
        ))}
      </div>
      {tab === "month" ? <TeamReviews embedded /> : tab === "all" ? <AllReviews embedded /> : <PerformanceHrms embedded />}
    </PageContainer>
  );
}
