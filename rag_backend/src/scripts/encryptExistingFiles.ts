/**
 * One-time (safe to repeat) compression and encryption of files saved before it was switched on.
 *   node dist/scripts/encryptExistingFiles.js
 * Each file is checked to open back to exactly the same bytes before the original is replaced. Prints counts only.
 */
import fs from "fs";
import path from "path";
import { sealFile, openFile } from "../config/fileVault";

const root = process.env.LOCAL_STORAGE_ROOT || path.join(process.cwd(), "uploads", "storage");

function walk(dir: string): string[] {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        const full = path.join(dir, e.name);
        return e.isDirectory() ? walk(full) : e.isFile() ? [full] : [];
    });
}

if (!process.env.FIELD_KEY) throw new Error("FIELD_KEY is not set: nothing was changed");
let done = 0;
let already = 0;
let before = 0;
let after = 0;
for (const file of walk(root)) {
    const plain = fs.readFileSync(file);
    if (plain.subarray(0, 4).toString("latin1") === "CHR1") { already += 1; continue; }
    const sealed = sealFile(plain);
    if (!openFile(sealed).equals(plain)) throw new Error("A file did not open back identically: stopped");
    fs.writeFileSync(file + ".sealing", sealed);
    fs.renameSync(file + ".sealing", file);
    done += 1;
    before += plain.length;
    after += sealed.length;
}
console.log(`Encrypted ${done} files (${before} bytes to ${after} bytes); ${already} were already encrypted.`);
