import crypto from "crypto";
import zlib from "zlib";

/**
 * Every stored file is compressed without loss (only when that actually makes it smaller) and then encrypted with
 * AES-256-GCM, before it touches disk or cloud storage. Reading reverses both. Files saved before this was switched on
 * carry no header and are returned as they are.
 *
 * Layout: "CHR1" | flags (1 = compressed) | 12-byte nonce | 16-byte tag | encrypted bytes.
 */
const MAGIC = Buffer.from("CHR1");

function key(): Buffer | null {
    const secret = process.env.FIELD_KEY;
    if (!secret) {
        if (process.env.NODE_ENV === "production") throw new Error("FIELD_KEY must be set in production");
        return null;
    }
    return crypto.createHash("sha256").update("files|" + secret).digest();
}

export function sealFile(plain: Buffer): Buffer {
    const k = key();
    if (!k) return plain;
    // Quality 5 keeps saving fast; already-compressed formats (JPEG, most PDFs, zip) are left as they are.
    const packed = zlib.brotliCompressSync(plain, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } });
    const compressed = packed.length < plain.length * 0.95;
    const iv = crypto.randomBytes(12);
    const flags = Buffer.from([compressed ? 1 : 0]);
    const cipher = crypto.createCipheriv("aes-256-gcm", k, iv);
    cipher.setAAD(Buffer.concat([MAGIC, flags]));
    const body = Buffer.concat([cipher.update(compressed ? packed : plain), cipher.final()]);
    return Buffer.concat([MAGIC, flags, iv, cipher.getAuthTag(), body]);
}

export function openFile(stored: Buffer): Buffer {
    if (stored.length < 33 || !stored.subarray(0, 4).equals(MAGIC)) return stored;
    const k = key();
    if (!k) throw new Error("FIELD_KEY is needed to read stored files");
    const flags = stored.subarray(4, 5);
    const decipher = crypto.createDecipheriv("aes-256-gcm", k, stored.subarray(5, 17));
    decipher.setAAD(Buffer.concat([MAGIC, flags]));
    decipher.setAuthTag(stored.subarray(17, 33));
    const body = Buffer.concat([decipher.update(stored.subarray(33)), decipher.final()]);
    return flags[0] === 1 ? zlib.brotliDecompressSync(body) : body;
}
