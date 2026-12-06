import ExcelJS from "exceljs";

/** Rows of the first sheet of an uploaded .xlsx, as the text each cell shows. Anything that is not a zip is read as plain comma-separated lines. */
export async function readSheet(buffer: Buffer): Promise<string[][]> {
  if (buffer.subarray(0, 2).toString() !== "PK") {
    return buffer.toString("utf-8").split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(","));
  }
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as any);
  const rows: string[][] = [];
  workbook.worksheets[0]?.eachRow((row) => {
    const cells: string[] = [];
    row.eachCell({ includeEmpty: true }, (cell) => cells.push(cell.text));
    rows.push(cells);
  });
  return rows;
}
