import { registerDailyJob } from "../services/scheduler";
import { AutoTasks } from "../services/autoTasks.service";

export function initAutoTasksJob() {
    registerDailyJob({
        name: "auto-tasks-sweep",
        run: async () => {
            await AutoTasks.sweep();
        },
    });
}
