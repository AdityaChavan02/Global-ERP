import { Request, Response } from 'express';
import { runFolderIngestionWorker, TrackName, TRACK_CONFIG } from '../workers/folder-ingestion.worker';

export class FolderIngestionController {

  /**
   * POST /api/rag/ingest-folder
   * Body: { "folderPath": "sp7_docs/Part_A", "track": "sp7" }
   *
   * Starts a background ingestion job that:
   *  1. Recursively scans all PDF files under folderPath (any sub-folder depth)
   *  2. Processes each PDF through the full Track 2 pipeline
   *     (parse → Vision AI image descriptions → hierarchy chunking → embed → Qdrant + PostgreSQL)
   *  3. Writes vectors into the Qdrant collection assigned to the given track
   *
   * Valid tracks: is_code | sp7 | aci | bs_codes | euro_codes
   */
  async ingestFolder(req: Request, res: Response) {
    try {
      const { folderPath, track } = req.body;

      // Validate required fields
      if (!folderPath || typeof folderPath !== 'string' || folderPath.trim().length === 0) {
        return res.status(400).json({ error: 'folderPath is required and must be a non-empty string.' });
      }

      if (!track || typeof track !== 'string') {
        return res.status(400).json({
          error: 'track is required.',
          validTracks: Object.keys(TRACK_CONFIG),
        });
      }

      const validTracks = Object.keys(TRACK_CONFIG);
      if (!validTracks.includes(track)) {
        return res.status(400).json({
          error: `Invalid track: "${track}".`,
          validTracks,
        });
      }

      // Kick off background ingestion
      const result = await runFolderIngestionWorker(folderPath.trim(), track as TrackName);

      return res.status(202).json({
        success: true,
        message: result.message,
        folderPath: result.folderPath,
        track: result.track,
        qdrantCollection: result.collection,
        note: 'Each PDF found recursively under folderPath will be processed through the full pipeline. Check server logs for per-file progress.',
      });

    } catch (error: any) {
      console.error('[FolderIngestionController] Error:', error);
      return res.status(500).json({ error: error.message || 'Something went wrong on our side. Please try again in a moment.' });
    }
  }
}

export const folderIngestionController = new FolderIngestionController();
