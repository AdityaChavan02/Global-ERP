import crypto from "crypto";
import type { PrismaClient } from "@prisma/client";

/**
 * Identity and bank numbers are encrypted in the database with AES-256-GCM (NIST SP 800-38D), each value with its own
 * random nonce and an integrity tag. This covers the employee record and the same details typed into the onboarding,
 * ESI, EPF, nomination and application forms. The rest of the code keeps working with plain values: they are encrypted
 * on the way in and decrypted on the way out, here and nowhere else.
 *
 * FIELD_KEY lives outside the database and outside git. LOSING IT LOSES THESE VALUES: keep an offline copy.
 */
export const PROTECTED_FIELDS = ["aadhaar", "panNo", "bankAccountNumber", "passportNo"] as const;
export const FORM_MODELS = ["onboardingSubmission", "eSISubmission", "ePFSubmission", "nominationSubmission", "recruitmentFormSubmission"] as const;
const PREFIX = "enc:v1:";
// Names of the answers, anywhere inside a saved form, that identify a person or their bank.
const SENSITIVE_KEY = /aadh?aar|^pan$|pan_?(no|num|card)|account_?(no|num)|bank_?ac|ifsc|passport|^uan|uan_?(no|num)|(esic?|pf|insurance)_?(ip_?)?(no|num)|voter|driving_?licen/i;

function key(): Buffer | null {
    const secret = process.env.FIELD_KEY;
    if (!secret) {
        if (process.env.NODE_ENV === "production") throw new Error("FIELD_KEY must be set in production");
        return null;
    }
    if (secret.length < 32) throw new Error("FIELD_KEY is too short: use at least 32 random characters");
    return crypto.createHash("sha256").update("field|" + secret).digest();
}

export function encryptField(value: string): string {
    const k = key();
    if (!k || !value || value.startsWith(PREFIX)) return value;
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv("aes-256-gcm", k, iv);
    const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
    return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}

export function decryptField<T>(value: T): T | string {
    if (typeof value !== "string" || !value.startsWith(PREFIX)) return value;
    const k = key();
    if (!k) throw new Error("FIELD_KEY is needed to read encrypted values");
    const raw = Buffer.from(value.slice(PREFIX.length), "base64");
    const decipher = crypto.createDecipheriv("aes-256-gcm", k, raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString("utf8");
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype;

/** Returns a copy of a saved form with the sensitive answers encrypted. */
export function sealForm(value: unknown, name = ""): unknown {
    if (typeof value === "string") return SENSITIVE_KEY.test(name) ? encryptField(value) : value;
    if (Array.isArray(value)) return value.map((v) => sealForm(v, name));
    if (isPlainObject(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, sealForm(v, k)]));
    return value;
}

export function openForm(value: unknown): unknown {
    if (typeof value === "string") return decryptField(value);
    if (Array.isArray(value)) return value.map(openForm);
    if (isPlainObject(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, openForm(v)]));
    return value;
}

function seal(data: unknown): void {
    if (Array.isArray(data)) return data.forEach(seal);
    if (!data || typeof data !== "object") return;
    const row = data as Record<string, unknown>;
    for (const f of PROTECTED_FIELDS) {
        const v = row[f];
        if (typeof v === "string") row[f] = encryptField(v);
        else if (v && typeof v === "object" && typeof (v as { set?: unknown }).set === "string") (v as { set: string }).set = encryptField((v as { set: string }).set);
    }
}

function sealFormData(data: unknown): void {
    if (Array.isArray(data)) return data.forEach(sealFormData);
    if (!data || typeof data !== "object") return;
    const row = data as Record<string, unknown>;
    if (row.formData !== undefined) row.formData = sealForm(row.formData);
}

type Operation = { args: any; query: (a: any) => Promise<any> };

/** Wraps a Prisma client so the protected fields are encrypted at rest. */
export function protect(client: PrismaClient): PrismaClient {
    const open = (f: (typeof PROTECTED_FIELDS)[number]) => ({ needs: { [f]: true }, compute: (e: Record<string, unknown>) => decryptField(e[f]) });
    const sealing = (apply: (data: unknown) => void) => ({
        async $allOperations({ args, query }: Operation) {
            apply(args?.data);
            apply(args?.create);
            apply(args?.update);
            return query(args);
        },
    });
    const form = { formData: { needs: { formData: true }, compute: (e: Record<string, unknown>) => openForm(e.formData) } };
    return client.$extends({
        query: { employee: sealing(seal), student: sealing(seal), ...Object.fromEntries(FORM_MODELS.map((m) => [m, sealing(sealFormData)])) },
        result: {
            employee: { aadhaar: open("aadhaar"), panNo: open("panNo"), bankAccountNumber: open("bankAccountNumber"), passportNo: open("passportNo") },
            student: { aadhaar: open("aadhaar"), panNo: open("panNo"), bankAccountNumber: open("bankAccountNumber") },
            ...Object.fromEntries(FORM_MODELS.map((m) => [m, form])),
        },
    } as any) as unknown as PrismaClient;
}
