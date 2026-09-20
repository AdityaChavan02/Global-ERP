const ESCALATION_DEPARTMENTS = [
  { srNo: "A", department: "Owners" },
  { srNo: "B", department: "Director" },
  { srNo: "C", department: "Drawings" },
  { srNo: "D", department: "Technical Submittals" },
  { srNo: "E", department: "Billing / Payments" },
  { srNo: "F", department: "Commercials / Quotations" },
];

const normalizeEscalationRows = (formData: any) => {
  if (!Array.isArray(formData?.escalationMatrix)) return null;

  return ESCALATION_DEPARTMENTS.map((baseRow, index) => {
    const row = formData.escalationMatrix[index] || {};
    return {
      srNo: row.srNo || baseRow.srNo,
      department: row.department || baseRow.department,
      nameOfPerson: row.nameOfPerson || null,
      designation: row.designation || null,
      emailId: row.emailId || null,
      mobileNo: row.mobileNo || null,
      sortOrder: index + 1,
    };
  });
};

// Uses Prisma model methods rather than $executeRaw. Parameterised raw
// statements allocate named server-side prepared statements ("sNN"), which
// the Supabase transaction-mode pooler drops between checkouts -- inside the
// interactive $transaction this runs in, that surfaced as
// `prepared statement "sNN" does not exist` (SQLSTATE 26000) on vendor
// registration submit. Model calls go through Prisma's pooler-safe path.
export const syncVendorEscalationContacts = async (prisma: any, registrationRequestId: string, formData: any) => {
  const rows = normalizeEscalationRows(formData);
  if (!rows) return;

  await prisma.vendorEscalationContact.deleteMany({
    where: { registrationRequestId },
  });

  await prisma.vendorEscalationContact.createMany({
    data: rows.map((row) => ({
      registrationRequestId,
      srNo: row.srNo,
      department: row.department,
      nameOfPerson: row.nameOfPerson,
      designation: row.designation,
      emailId: row.emailId,
      mobileNo: row.mobileNo,
      sortOrder: row.sortOrder,
    })),
  });
};

export const getVendorEscalationContacts = async (prisma: any, registrationRequestId: string): Promise<any[]> => {
  return prisma.vendorEscalationContact.findMany({
    where: { registrationRequestId },
    orderBy: [{ sortOrder: "asc" }, { srNo: "asc" }],
    select: {
      srNo: true,
      department: true,
      nameOfPerson: true,
      designation: true,
      emailId: true,
      mobileNo: true,
    },
  });
};

export const withEscalationMatrix = (registrationData: any, escalationContacts: any[]) => {
  if (!registrationData) return registrationData;
  const formData = registrationData.formData && typeof registrationData.formData === "object"
    ? { ...registrationData.formData }
    : {};

  if (escalationContacts.length > 0) {
    formData.escalationMatrix = escalationContacts;
  }

  return {
    ...registrationData,
    formData,
  };
};
