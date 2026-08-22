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
    // Here targetDept could be "finance". We'll just assign it to some generic admin/department head ID
    // or we'll just not create a notification if it's strictly employee bound and we don't know the employee ID.
    // Let's create it for 'hr@globalerp.com' employee (EMP123 maybe? or we skip for now).
    // Let's check for an employee in the target department.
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
