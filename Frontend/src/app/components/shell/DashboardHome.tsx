import { getCurrentUser } from "../../utils/auth";
import MyWork from "./MyWork";
import { Reveal } from "../motion/Reveal";

function greetingForHour(hour: number): string {
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

export default function DashboardHome() {
  const user = getCurrentUser();
  const hour = new Date().getHours();

  return (
    <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-[1600px] mx-auto space-y-8">
      <Reveal>
        <h1 className="text-page-title text-foreground">
          {greetingForHour(hour)}, {user?.name?.split(" ")[0] ?? "there"}
        </h1>
        <p className="text-body text-muted-foreground mt-1">Here is what is happening across your work today.</p>
      </Reveal>

      <Reveal delay={0.08}>
        <MyWork />
      </Reveal>
    </div>
  );
}
