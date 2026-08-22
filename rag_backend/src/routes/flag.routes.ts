import express from 'express';
import prisma from '../prisma/client';

const router = express.Router();

router.post('/flags', async (req, res) => {
  try {
    const { entityType, entityId, field, remark, flaggedBy, targetDept } = req.body;
    const flag = await prisma.dataFlag.create({
      data: {
        entityType,
        entityId,
        field,
        remark,
        flaggedBy,
        targetDept,
      }
    });

    // Create Notification
    await prisma.notification.create({
      data: {
        userId: targetDept, // Usually notifications go to userId, but here we'll abuse it for dept or broadcast
        type: 'DATA_FLAG',
        message: `Data mismatch flagged by ${flaggedBy} in ${entityType}. Remark: ${remark}`,
      }
    });

    res.json({ success: true, data: flag });
  } catch (error) {
    console.error('Error creating flag:', error);
    res.status(500).json({ success: false, error: 'Failed to create flag' });
  }
});

router.get('/flags', async (req, res) => {
  try {
    const flags = await prisma.dataFlag.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, data: flags });
  } catch (error) {
    console.error('Error fetching flags:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch flags' });
  }
});

export default router;
