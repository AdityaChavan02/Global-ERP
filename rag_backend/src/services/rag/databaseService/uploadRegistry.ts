/**
 * uploadRegistry.ts
 *
 * A simple in-memory registry that tracks the URLs of recently
 * uploaded files.  The Data Import pipeline queries this registry to resolve
 * the spreadsheet URL without depending on the frontend to pass it back.
 *
 * NOTE: File upload from chat is currently disabled.
 * This module is kept as a stub for future use.
 */

interface UploadEntry {
  filename: string;
  url: string;
  departmentId?: string;
  uploadedAt: Date;
}

// Most-recent-first list, capped at 100 entries
const recentUploads: UploadEntry[] = [];
const MAX_ENTRIES = 100;

/**
 * Record a successful upload so the import pipeline can find it later.
 */
export function registerUpload(
  filename: string,
  url: string,
  departmentId?: string
): void {
  recentUploads.unshift({
    filename,
    url,
    departmentId,
    uploadedAt: new Date(),
  });

  // Keep the list bounded
  if (recentUploads.length > MAX_ENTRIES) {
    recentUploads.length = MAX_ENTRIES;
  }

  console.log(
    `[UploadRegistry] Registered: ${filename} → ${url} (dept=${departmentId ?? "none"})`
  );
}

/**
 * Find the most recent upload URL, optionally matching a specific filename.
 *
 * @param mentionedFilename - partial filename from the user's query (e.g. "employee_data")
 * @param departmentId      - restrict to uploads from this department
 */
export function findRecentUploadUrl(
  mentionedFilename?: string | null,
  departmentId?: string
): string | undefined {
  for (const entry of recentUploads) {
    // Optional department filter
    if (departmentId && entry.departmentId && entry.departmentId !== departmentId) {
      continue;
    }

    if (mentionedFilename) {
      // Fuzzy match: check if the stored filename contains the mentioned substring
      const storedLower = entry.filename.toLowerCase();
      const mentionedLower = mentionedFilename.toLowerCase()
        // Strip extension if present
        .replace(/\.(xlsx|xls|csv|txt)$/i, "");
      if (storedLower.includes(mentionedLower) || mentionedLower.includes(storedLower.replace(/\.[^.]+$/, ""))) {
        return entry.url;
      }
    } else {
      // No specific file mentioned - return the most recent spreadsheet
      if (/\.(xlsx|xls|csv)$/i.test(entry.filename)) {
        return entry.url;
      }
    }
  }

  return undefined;
}
