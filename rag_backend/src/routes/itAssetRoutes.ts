import { Router } from 'express';
import { createItAssets, listItAssets } from '../controllers/itAssetController';
import { protect } from '../middleware/authMiddleware';

const router = Router();

router.get('/', protect, listItAssets);
router.post('/', protect, createItAssets);

export default router;
