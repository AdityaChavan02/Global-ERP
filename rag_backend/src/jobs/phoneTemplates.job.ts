import { registerDailyJob } from "../services/scheduler";
import { deleteTemplatesOfLeavers } from "../services/phonePunch.service";

/** Face templates are deleted for people who have left the company (compliance register R3). */
export function registerPhoneTemplateCleanupJob() {
    registerDailyJob({
        name: "phone-punch-template-cleanup",
        run: async () => { const n = await deleteTemplatesOfLeavers(); if (n) console.log(`[phone-punch] deleted ${n} face template(s) of people who left`); },
    });
}
