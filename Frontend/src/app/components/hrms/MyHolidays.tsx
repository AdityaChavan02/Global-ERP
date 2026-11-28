import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import HolidayCalendarWidget from "./HolidayCalendarWidget";
import { hrmsApi, LeaveApplication } from "../../services/hrmsApi";

/** The company holiday calendar on its own screen, with the person's own leave marked on it. */
export default function MyHolidays() {
  const [applications, setApplications] = useState<LeaveApplication[]>([]);
  useEffect(() => {
    hrmsApi.listMyLeaveApplications().then((r) => setApplications(r.data ?? [])).catch(() => setApplications([]));
  }, []);
  return (
    <PageContainer title="Holiday Calendar">
      <div className="mx-auto max-w-xl">
        <HolidayCalendarWidget leaveApplications={applications} />
      </div>
    </PageContainer>
  );
}
