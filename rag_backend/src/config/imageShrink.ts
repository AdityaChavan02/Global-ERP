import { Jimp } from "jimp";

/**
 * Every uploaded photo is made smaller before it is stored: no side longer than 1600 px, JPEG at quality 72 (plenty to
 * read an ID card or a bill). PDFs and other documents are only compressed losslessly by the file vault. If anything
 * goes wrong, or the result is not clearly smaller, the original is kept as it was.
 * Library: jimp (MIT, pure JavaScript).
 */
const MIN_BYTES = 200 * 1024;
const MAX_BYTES = 25 * 1024 * 1024;
const SIDE = 1600;

export async function shrinkUpload(buf: Buffer, mime: string): Promise<Buffer> {
    const m = (mime || "").toLowerCase();
    if ((m !== "image/jpeg" && m !== "image/jpg" && m !== "image/png") || buf.length < MIN_BYTES || buf.length > MAX_BYTES) return buf;
    try {
        const img = await Jimp.read(buf);
        if (Math.max(img.width, img.height) > SIDE) img.scaleToFit({ w: SIDE, h: SIDE });
        const out = m === "image/png" ? await img.getBuffer("image/png") : await img.getBuffer("image/jpeg", { quality: 72 });
        return out.length < buf.length * 0.9 ? out : buf;
    } catch {
        return buf;
    }
}
