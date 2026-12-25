import { registerDailyJob } from "../services/scheduler";
import { deleteTemplatesOfLeavers, deleteOldSelfies, remindFaceSetup } from "../services/phonePunch.service";

/** Face templates are deleted for people who have left the company (compliance register R3). */
export function registerPhoneTemplateCleanupJob() {
    registerDailyJob({
        name: "phone-punch-template-cleanup",
        run: async () => {
            const n = await deleteTemplatesOfLeavers(); if (n) console.log(`[phone-punch] deleted ${n} face template(s) of people who left`);
            const reminded = await remindFaceSetup(); if (reminded) console.log(`[phone-punch] reminded ${reminded} person(s) to set up their face`);
            const pictures = await deleteOldSelfies(); if (pictures) console.log(`[phone-punch] deleted ${pictures} punch picture(s) past retention`);
        },
    });
}
