import JSZip from "jszip";

const xml = (v: unknown) =>
  String(v)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const PKG = "http://schemas.openxmlformats.org/package/2006";
const DOC = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml";

/** A one-sheet .xlsx file. Text is stored as text, so a cell can never run as a formula. */
export async function xlsxBlob(sheetName: string, rows: Record<string, unknown>[], widths: number[] = []): Promise<Blob> {
  const keys = Object.keys(rows[0] ?? {});
  const row = (cells: unknown[]) =>
    `<row>${cells.map((v) => (typeof v === "number" && Number.isFinite(v) ? `<c><v>${v}</v></c>` : `<c t="inlineStr"><is><t xml:space="preserve">${xml(v ?? "")}</t></is></c>`)).join("")}</row>`;
  const cols = widths.length ? `<cols>${widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join("")}</cols>` : "";
  const name = xml(sheetName.replace(/[\\/?*[\]:]/g, " ").slice(0, 31) || "Sheet1");

  const zip = new JSZip();
  zip.file("[Content_Types].xml", `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${TYPE}.worksheet+xml"/></Types>`);
  zip.file("_rels/.rels", `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${DOC}/officeDocument" Target="xl/workbook.xml"/></Relationships>`);
  zip.file("xl/workbook.xml", `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${DOC}"><sheets><sheet name="${name}" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels", `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${DOC}/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`);
  zip.file("xl/worksheets/sheet1.xml", `${HEAD}<worksheet xmlns="${MAIN}">${cols}<sheetData>${row(keys)}${rows.map((r) => row(keys.map((k) => r[k]))).join("")}</sheetData></worksheet>`);
  return zip.generateAsync({ type: "blob", mimeType: `${TYPE}.sheet`, compression: "DEFLATE" });
}

export async function downloadXlsx(filename: string, sheetName: string, rows: Record<string, unknown>[], widths: number[] = []) {
  const url = URL.createObjectURL(await xlsxBlob(sheetName, rows, widths));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
