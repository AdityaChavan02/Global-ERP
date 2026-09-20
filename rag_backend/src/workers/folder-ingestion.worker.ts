import { ingestionService as isCodeService } from '../services/rag/isCode/ingestion.service';
import { ingestionService as sp7Service } from '../services/rag/sp7/ingestion.service';
import { ingestionService as aciService } from '../services/rag/aci/ingestion.service';
import { ingestionService as bsCodesService } from '../services/rag/bsCodes/ingestion.service';
import { ingestionService as euroCodesService } from '../services/rag/euroCodes/ingestion.service';

// Map each track name to its ingestion service and Qdrant collection
const TRACK_CONFIG: Record<string, { service: any; collection: string }> = {
  is_code:    { service: isCodeService,  collection: process.env.IS_CODE_COLLECTION   || 'is_code'       },
  sp7:        { service: sp7Service,     collection: process.env.SP7_COLLECTION        || 'sp_7'          },
  aci:        { service: aciService,     collection: process.env.ACI_COLLECTION        || 'aci'           },
  bs_codes:   { service: bsCodesService, collection: process.env.BS_CODES_COLLECTION  || 'bs_codes_str'  },
  euro_codes: { service: euroCodesService, collection: process.env.EURO_CODES_COLLECTION || 'euro_codes' },
};

export type TrackName = keyof typeof TRACK_CONFIG;

/**
 * Kicks off a folder-level ingestion job for a given track.
 * Recursively finds all PDFs under folderPath (any depth) and processes each
 * through the full Track 2-identical pipeline.
 *
 * @param folderPath R2 Storage folder path (e.g. 'sp7_docs/' or 'sp7_docs/Part_A')
 * @param track One of: 'is_code' | 'sp7' | 'aci' | 'bs_codes' | 'euro_codes'
 */
export async function runFolderIngestionWorker(
  folderPath: string,
  track: TrackName
): Promise<{ message: string; folderPath: string; track: string; collection: string }> {
  const config = TRACK_CONFIG[track];

  if (!config) {
    throw new Error(
      `Unknown track: "${track}". Valid tracks: ${Object.keys(TRACK_CONFIG).join(', ')}`
    );
  }

  console.log(`[FolderIngestionWorker] Starting | Track: ${track} | Folder: ${folderPath} | Collection: ${config.collection}`);

  // Run folder ingestion in the background (non-blocking)
  setImmediate(() => {
    config.service
      .processFolder(folderPath, config.collection)
      .then((result: any) => {
        console.log(`[FolderIngestionWorker] Done | Track: ${track} | Total: ${result.total} | Succeeded: ${result.succeeded} | Failed: ${result.failed}`);
      })
      .catch((err: any) => {
        console.error(`[FolderIngestionWorker] Fatal error | Track: ${track}`, err);
      });
  });

  return {
    message: 'Folder ingestion started in background',
    folderPath,
    track,
    collection: config.collection,
  };
}

export { TRACK_CONFIG };
