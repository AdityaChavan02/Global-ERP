/**
 * Moves every encrypted value and file from the old key to a new one.
 * Back up the database and the storage folder first, stop people using the product, then run inside the server:
 *   OLD_FIELD_KEY=<current> NEW_FIELD_KEY=<new> node dist/scripts/rotateFieldKey.js
 * then put the new key in FIELD_KEY and restart. All database changes happen together or not at all; each file is
 * checked before it replaces the old one. Prints counts only.
 */
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";
import { PROTECTED_FIELDS, FORM_MODELS, encryptField, decryptField, sealForm, openForm } from "../prisma/fieldCrypto";
import { sealFile, openFile } from "../config/fileVault";

const oldKey = process.env.OLD_FIELD_KEY;
const newKey = process.env.NEW_FIELD_KEY;
const using = <T>(k: string, work: () => T): T => { process.env.FIELD_KEY = k; return work(); };

function walk(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

async function main() {
    if (!oldKey || !newKey || newKey.length < 48 || oldKey === newKey) throw new Error("Give OLD_FIELD_KEY and a different NEW_FIELD_KEY of at least 48 characters. Nothing was changed.");
    const db = new PrismaClient();
    let values = 0, forms = 0, files = 0;
    try {
        // Files first, into new copies; they replace the old ones only after the database has been rewritten.
        const root = process.env.LOCAL_STORAGE_ROOT || path.join(process.cwd(), "uploads", "storage");
        const staged: string[] = [];
        for (const file of walk(root)) {
            const stored = fs.readFileSync(file);
            if (stored.subarray(0, 4).toString("latin1") !== "CHR1") continue;
            const plain = using(oldKey, () => openFile(stored));
            const sealed = using(newKey, () => sealFile(plain));
            if (!using(newKey, () => openFile(sealed)).equals(plain)) throw new Error("A file did not open back identically. Nothing was changed.");
            fs.writeFileSync(file + ".rotating", sealed);
            staged.push(file);
        }
        await db.$transaction(async (tx) => {
            const columns = PROTECTED_FIELDS.map((f) => `"${f}"`).join(", ");
            for (const row of await tx.$queryRawUnsafe<Record<string, unknown>[]>(`SELECT "EMPNO", ${columns} FROM "Employee" FOR UPDATE`)) {
                for (const f of PROTECTED_FIELDS) {
                    const v = row[f];
                    if (typeof v !== "string" || !v.startsWith("enc:v1:")) continue;
                    const plain = using(oldKey, () => decryptField(v)) as string;
                    await tx.$executeRawUnsafe(`UPDATE "Employee" SET "${f}" = $1 WHERE "EMPNO" = $2`, using(newKey, () => encryptField(plain)), row.EMPNO);
                    values += 1;
                }
            }
            for (const model of FORM_MODELS) {
                const table = (tx as any)[model];
                for (const row of await table.findMany({ select: { id: true, formData: true } })) {
                    if (row.formData === null || !JSON.stringify(row.formData).includes("enc:v1:")) continue;
                    const plain = using(oldKey, () => openForm(row.formData));
                    await table.update({ where: { id: row.id }, data: { formData: using(newKey, () => sealForm(plain)) } });
                    forms += 1;
                }
            }
        }, { timeout: 600_000 });
        for (const file of staged) { fs.renameSync(file + ".rotating", file); files += 1; }
        console.log(`Rotated ${values} values, ${forms} saved forms and ${files} files. Now set FIELD_KEY to the new key and restart.`);
    } finally {
        await db.$disconnect();
    }
}

main().catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
