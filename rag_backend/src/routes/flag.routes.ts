import express from 'express';
import prisma from '../prisma/client';
import { authMiddleware } from '../middleware/authMiddleware';
import { requireAuth } from '../middleware/rbac';
import { attachRlsDb } from '../middleware/rlsContext';

const router = express.Router();

// data_flags is part of the project-centric cluster: reads/writes go
// through the RLS-bound req.db client. The notification fan-out below still
// uses the bypass `prisma` (Employee / hr_notifications are a later
// cluster).
router.use(authMiddleware, requireAuth, attachRlsDb);

router.post('/flags', async (req, res) => {
  try {
    const { entityType, entityId, field, remark, flaggedBy, targetDept } = req.body;
    const flag = await req.db!.dataFlag.create({
      data: {
        entityType,
        entityId,
        field,
        remark,
        flaggedBy,
        targetDept,
      }
    });

    // Notify a member of the target department, if one can be found.
    const deptHead = await prisma.employee.findFirst({
      where: { department: targetDept }
    });

    if (deptHead) {
      await prisma.notification.create({
        data: {
          recipientEmployeeId: deptHead.EMPNO,
          type: 'DATA_FLAG',
          title: 'Data Mismatch Flagged',
          body: `Data mismatch flagged by ${flaggedBy} in ${entityType}. Remark: ${remark}`,
          dedupeKey: `dataflag:${flag.id}`
        }
      });
    }

    res.json({ success: true, data: flag });
  } catch (error) {
    console.error('Error creating flag:', error);
    res.status(500).json({ success: false, error: 'We couldn\'t create flag just now. Please try again.' });
  }
});

router.get('/flags', async (req, res) => {
  try {
    const flags = await req.db!.dataFlag.findMany({
      orderBy: { createdAt: 'desc' }
    });
    res.json({ success: true, data: flags });
  } catch (error) {
    console.error('Error fetching flags:', error);
    res.status(500).json({ success: false, error: 'We couldn\'t load flags just now. Please try again in a moment.' });
  }
});

export default router;
