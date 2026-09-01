const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, 'rag_backend', 'src', 'routes', 'pmg.routes.ts');
let code = fs.readFileSync(file, 'utf-8');

// 1. Add new /access routes at the end, just before `export default router;`
const accessRoutes = `
/**
 * GET /api/pmg/access
 * Gets all project access rules
 */
router.get('/access', authMiddleware, requireAuth, loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    const rules = await prisma.pmgProjectAccess.findMany();
    return res.json({ success: true, access: rules });
  } catch (error: any) {
    console.error('[PMG Routes] Error getting access:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/pmg/access
 * PMG creates/updates a project access grant
 */
router.post('/access', authMiddleware, requireAuth, loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    if (req.user?.department_id !== 'dept-pmg') {
      return res.status(403).json({ success: false, error: 'Only PMG can grant access' });
    }
    const { projectId, employeeId, visibilityLevel, canEdit } = req.body;
    
    const upserted = await prisma.pmgProjectAccess.upsert({
      where: { projectId_employeeId: { projectId, employeeId } },
      update: { visibilityLevel, canEdit, grantedBy: req.user?.id || 'unknown' },
      create: { projectId, employeeId, visibilityLevel, canEdit, grantedBy: req.user?.id || 'unknown', isActive: true }
    });
    return res.json({ success: true, access: upserted });
  } catch (error: any) {
    console.error('[PMG Routes] Error granting access:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * PATCH /api/pmg/access/:id/toggle
 * HOD toggles the active status of an access grant
 */
router.patch('/access/:id/toggle', authMiddleware, requireAuth, loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    const { isActive } = req.body;
    const ruleId = req.params.id;

    const rule = await prisma.pmgProjectAccess.findUnique({ where: { id: ruleId } });
    if (!rule) return res.status(404).json({ success: false, error: 'Rule not found' });

    if (req.user?.department_id !== 'dept-pmg') {
      const emp = await prisma.employee.findUnique({ where: { EMPNO: rule.employeeId } });
      if (emp?.reportingManagerId !== req.user?.employee_id && req.user?.role !== 'HOD') {
         return res.status(403).json({ success: false, error: 'Only HOD or PMG can toggle this access' });
      }
    }

    const updated = await prisma.pmgProjectAccess.update({
      where: { id: ruleId },
      data: { isActive }
    });
    return res.json({ success: true, access: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error toggling access:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});
`;

code = code.replace('export default router;', accessRoutes + '\nexport default router;');

// 2. Modify GET /billing-collection
const oldGetBilling = `router.get('/billing-collection', async (req: Request, res: Response) => {
  try {
    const entries = await prisma.pmgBillingCollectionEntry.findMany({
      include: { months: true },
      orderBy: { srNo: 'asc' }
    });
    return res.json({ success: true, data: entries });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching billing collection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});`;

const newGetBilling = `router.get('/billing-collection', authMiddleware, requireAuth, loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    let entries = await prisma.pmgBillingCollectionEntry.findMany({
      include: { months: true },
      orderBy: { srNo: 'asc' }
    });
    
    // RBAC logic
    if (req.user?.department_id !== 'dept-pmg') {
      const myAccess = await prisma.pmgProjectAccess.findMany({
        where: { employeeId: req.user?.employee_id, isActive: true }
      });
      const allowedProjectIds = new Set(myAccess.map(a => a.projectId));
      entries = entries.filter(e => e.projectId && allowedProjectIds.has(e.projectId));
    }

    return res.json({ success: true, data: entries });
  } catch (error: any) {
    console.error('[PMG Routes] Error fetching billing collection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});`;

code = code.replace(oldGetBilling, newGetBilling);

// 3. Modify PUT /billing-collection/:id
const oldPutBilling = `router.put('/billing-collection/:id', async (req: Request, res: Response) => {
  try {
    const { srNo, projectId, projectName, location, portfolio, openingOrder, currentOpenOrder, balanceAsOf, status } = req.body;
    const updated = await prisma.pmgBillingCollectionEntry.update({
      where: { id: req.params.id as string },
      data: { srNo, projectId, projectName, location, portfolio, openingOrder, currentOpenOrder, balanceAsOf, status },
      include: { months: true }
    });
    return res.json({ success: true, entry: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating billing collection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});`;

const newPutBilling = `router.put('/billing-collection/:id', authMiddleware, requireAuth, loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    const entryId = req.params.id as string;
    
    // Check Edit Rights
    if (req.user?.department_id !== 'dept-pmg') {
       const existingEntry = await prisma.pmgBillingCollectionEntry.findUnique({ where: { id: entryId } });
       if (existingEntry && existingEntry.projectId) {
          const access = await prisma.pmgProjectAccess.findUnique({
             where: { projectId_employeeId: { projectId: existingEntry.projectId, employeeId: req.user?.employee_id || '' } }
          });
          if (!access || !access.isActive || !access.canEdit) {
             return res.status(403).json({ success: false, error: 'You do not have edit rights for this project' });
          }
       }
    }

    const { srNo, projectId, projectName, location, portfolio, openingOrder, currentOpenOrder, balanceAsOf, status } = req.body;
    const updated = await prisma.pmgBillingCollectionEntry.update({
      where: { id: entryId },
      data: { srNo, projectId, projectName, location, portfolio, openingOrder, currentOpenOrder, balanceAsOf, status },
      include: { months: true }
    });
    return res.json({ success: true, entry: updated });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating billing collection:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});`;

code = code.replace(oldPutBilling, newPutBilling);

// 4. Modify POST /billing-collection/:id/months
const oldPostMonths = `router.post('/billing-collection/:id/months', async (req: Request, res: Response) => {
  try {
    const { metric, month, amount, isActual } = req.body;
    if (!metric || !month || amount === undefined) {
      return res.status(400).json({ success: false, error: 'Missing fields' });
    }
    const monthRecord = await prisma.pmgBillingCollectionMonth.upsert({
      where: { entryId_metric_month: { entryId: req.params.id as string, metric, month } },
      update: { amount, isActual: !!isActual },
      create: { entryId: req.params.id as string, metric, month, amount, isActual: !!isActual }
    });
    return res.json({ success: true, month: monthRecord });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating month:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});`;

const newPostMonths = `router.post('/billing-collection/:id/months', authMiddleware, requireAuth, loadEmployeeContext, async (req: HrmsRequest, res: Response) => {
  try {
    const entryId = req.params.id as string;
    
    // Check Edit Rights
    if (req.user?.department_id !== 'dept-pmg') {
       const existingEntry = await prisma.pmgBillingCollectionEntry.findUnique({ where: { id: entryId } });
       if (existingEntry && existingEntry.projectId) {
          const access = await prisma.pmgProjectAccess.findUnique({
             where: { projectId_employeeId: { projectId: existingEntry.projectId, employeeId: req.user?.employee_id || '' } }
          });
          if (!access || !access.isActive || !access.canEdit) {
             return res.status(403).json({ success: false, error: 'You do not have edit rights for this project' });
          }
       }
    }

    const { metric, month, amount, isActual } = req.body;
    if (!metric || !month || amount === undefined) {
      return res.status(400).json({ success: false, error: 'Missing fields' });
    }
    const monthRecord = await prisma.pmgBillingCollectionMonth.upsert({
      where: { entryId_metric_month: { entryId, metric, month } },
      update: { amount, isActual: !!isActual },
      create: { entryId, metric, month, amount, isActual: !!isActual }
    });
    return res.json({ success: true, month: monthRecord });
  } catch (error: any) {
    console.error('[PMG Routes] Error updating month:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
});`;

code = code.replace(oldPostMonths, newPostMonths);

fs.writeFileSync(file, code);
