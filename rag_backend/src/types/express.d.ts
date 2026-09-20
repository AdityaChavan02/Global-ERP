import type { RlsClient } from "../prisma/rlsClient";

// Request augmentation for the RLS-bound Prisma client. `req.db` is
// populated by `attachRlsDb` (see src/middleware/rlsContext.ts) for
// authenticated requests only; routes that have not been migrated to the
// project-centric RBAC model yet keep using the global `prisma` client and
// will not read this.
declare global {
    namespace Express {
        interface Request {
            db?: RlsClient;
        }
    }
}

export {};
