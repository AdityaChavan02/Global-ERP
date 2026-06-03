import { randomUUID } from "crypto";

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

export const syncVendorEscalationContacts = async (prisma: any, registrationRequestId: string, formData: any) => {
  const rows = normalizeEscalationRows(formData);
  if (!rows) return;

  await prisma.$transaction([
    prisma.$executeRaw`
      DELETE FROM "vendor_escalation_contacts"
      WHERE "registration_request_id" = ${registrationRequestId}::uuid
    `,
    ...rows.map((row) =>
      prisma.$executeRaw`
        INSERT INTO "vendor_escalation_contacts" (
          "id",
          "registration_request_id",
          "sr_no",
          "department",
          "name_of_person",
          "designation",
          "email_id",
          "mobile_no",
          "sort_order",
          "updated_at"
        )
        VALUES (
          ${randomUUID()}::uuid,
          ${registrationRequestId}::uuid,
          ${row.srNo},
          ${row.department},
          ${row.nameOfPerson},
          ${row.designation},
          ${row.emailId},
          ${row.mobileNo},
          ${row.sortOrder},
          NOW()
        )
      `
    ),
  ]);
};

export const getVendorEscalationContacts = async (prisma: any, registrationRequestId: string): Promise<any[]> => {
  return prisma.$queryRaw`
    SELECT
      "sr_no" AS "srNo",
      "department",
      "name_of_person" AS "nameOfPerson",
      "designation",
      "email_id" AS "emailId",
      "mobile_no" AS "mobileNo"
    FROM "vendor_escalation_contacts"
    WHERE "registration_request_id" = ${registrationRequestId}::uuid
    ORDER BY "sort_order" ASC, "sr_no" ASC
  `;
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
