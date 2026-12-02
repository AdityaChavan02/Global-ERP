import { registerDailyJob } from "../services/scheduler";
import { maintenanceReminders } from "../services/assetRegister.service";

export function registerAssetMaintenanceJob() {
    registerDailyJob({ name: "asset-maintenance-due", run: async () => { await maintenanceReminders(); } });
}
