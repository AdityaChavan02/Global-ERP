/**
 * One-time (safe to repeat) encryption of identity and bank numbers saved before field encryption was switched on, in the
 * employee records and in the saved forms. Run inside the server:  node dist/scripts/encryptExistingFields.js
 * Prints counts only, never values. All rows change together or none do.
 */
import { PrismaClient } from "@prisma/client";
import { isDeepStrictEqual } from "util";
import { PROTECTED_FIELDS, FORM_MODELS, encryptField, decryptField, sealForm, openForm } from "../prisma/fieldCrypto";

async function main() {
    if (!process.env.FIELD_KEY) throw new Error("FIELD_KEY is not set: nothing was changed");
    const db = new PrismaClient(); // deliberately unwrapped: it must see what is really stored
    try {
        const columns = PROTECTED_FIELDS.map((f) => `"${f}"`).join(", ");
        let records = 0;
        let values = 0;
        let forms = 0;
        await db.$transaction(
            async (tx) => {
                const rows = await tx.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT "EMPNO", ${columns} FROM "Employee" FOR UPDATE`);
                for (const row of rows) {
                    const sets: string[] = [];
                    const params: unknown[] = [];
                    for (const f of PROTECTED_FIELDS) {
                        const value = row[f];
                        if (typeof value !== "string" || !value || value.startsWith("enc:v1:")) continue;
                        const sealed = encryptField(value);
                        if (decryptField(sealed) !== value) throw new Error(`Encryption check failed on ${f}: nothing was changed`);
                        params.push(sealed);
                        sets.push(`"${f}" = $${params.length}`);
                    }
                    if (!sets.length) continue;
                    params.push(row.EMPNO);
                    await tx.$executeRawUnsafe(`UPDATE "Employee" SET ${sets.join(", ")} WHERE "EMPNO" = $${params.length}`, ...params);
                    records += 1;
                    values += sets.length;
                }
                for (const model of FORM_MODELS) {
                    const table = (tx as any)[model];
                    for (const row of await table.findMany({ select: { id: true, formData: true } })) {
                        if (row.formData === null) continue;
                        const sealed = sealForm(row.formData);
                        if (isDeepStrictEqual(sealed, row.formData)) continue;
                        if (!isDeepStrictEqual(openForm(sealed), openForm(row.formData))) throw new Error(`Encryption check failed on ${model}: nothing was changed`);
                        await table.update({ where: { id: row.id }, data: { formData: sealed } });
                        forms += 1;
                    }
                }
            },
            { timeout: 120_000 },
        );
        console.log(`Encrypted ${values} values in ${records} employee records, and ${forms} saved forms.`);
    } finally {
        await db.$disconnect();
    }
}

main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
});
