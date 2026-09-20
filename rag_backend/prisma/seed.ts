import { PrismaClient } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { DEFAULT_ORG_ID } from "../src/config/defaultOrg";

const prisma = new PrismaClient();

// Every department gets one full-access login: the department's own name,
// lowercased, as both email local-part and username (e.g. HR -> hr@erp.local
// / "hr"), password 123456, so every department has a real, working login.
//
// This department list is tenant #1's (Sukhakarta, a mechanical fabrication
// shop) real structure, not the product's fixed structure - Global-ERP is a
// multi-tenant product sold across industries, and the next customer (e.g.
// a law firm) will have a completely different department list configured
// through Company Settings at onboarding, not by editing this file. The
// old EPC/construction-consulting department list (Architecture, Structural,
// Mechanical HOD, Electrical, Plumbing, Delivery, PMG-as-a-department, etc.)
// was specific to the ORIGINAL company this app was forked from and has been
// removed entirely per the decision to strip all EPC-specific assumptions
// out of the product.
const departmentsData = [
  { id: "dept-admin", name: "Admin", code: "ADMIN" },
  { id: "dept-hr", name: "HR", code: "HR" },
  { id: "dept-finance", name: "Finance", code: "FIN" },
  { id: "dept-accounts", name: "Accounts", code: "ACC" },
  { id: "dept-procurement", name: "Procurement", code: "PROC" },
  { id: "dept-pmg", name: "PMG", code: "PMG" },
  { id: "dept-marketing", name: "Marketing", code: "MKT" },
  { id: "dept-laser", name: "Laser", code: "LASER" },
  { id: "dept-machine-shop", name: "Machine Shop", code: "MACH" },
  { id: "dept-lab", name: "Lab", code: "LAB" },
  { id: "dept-cleaning", name: "Cleaning", code: "CLEAN" },
];

function loginSlug(deptName: string): string {
  return deptName.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

// Role.HR is a real, checked role (see Frontend's isHr(): role === "HR" &&
// department_id === "dept-hr") that unlocks the actual HR admin portal -
// Recruitment Tracker, Forms & Logs, etc. Giving the hr@erp.local account
// role: "ADMIN" instead (as every other department got, for broad test
// access) meant it satisfied no HR-gated check and only ever saw the
// generic "My HR" self-service section every login sees regardless of role.
const ROLE_OVERRIDE_BY_DEPT: Record<string, "HR"> = {
  "dept-hr": "HR",
};

const usersData = departmentsData.map((dept, departmentIndex) => ({
  email: `${loginSlug(dept.name)}@erp.local`,
  username: loginSlug(dept.name),
  employee_id: `ADM-${dept.code}`,
  departmentIndex,
  role: (ROLE_OVERRIDE_BY_DEPT[dept.id] ?? "ADMIN") as "HR" | "ADMIN",
  is_ceo: false,
}));

// The director / CEO-equivalent login - see the Role.DIRECTOR comment in
// schema.prisma for how this interacts with role === MANAGEMENT checks
// elsewhere. Attached to dept-admin so a normal department dashboard is
// still available; CEO-gated views key off is_ceo, not department_id.
const directorUser = {
  email: "director@erp.local",
  username: "director",
  employee_id: "DIRECTOR-01",
  departmentIndex: 0, // dept-admin
  role: "DIRECTOR" as const,
  is_ceo: true,
};

const allUsersData = [...usersData, directorUser];

// NOTE: department-login accounts (admin@erp.local, hr@erp.local, ...) are
// portal-ACCESS accounts, not employees. A department is not a person, and
// giving each login a matching fake Employee row ("hr", "finance",
// "admin"...) used to leak them into Employee Master and the attendance
// dashboard as if they were real staff who punch in/out. They deliberately
// have NO Employee row: loadEmployeeContext() resolves req.employee to null
// for them (rbac.ts handles this by design - "HR accounts frequently have
// no Employee row at all"), so self-service features correctly report "no
// employee record" instead of a fabricated one. The real access model is:
// a real Employee is onboarded, then tagged with a role + department (e.g.
// role=HR, department_id=dept-hr), and THAT is what grants them the HR
// portal - not a shared department account. See factoryWorkersData below
// for what a real employee row looks like.

function buildSubmission(type: string, index: number, candidateId: string) {
  return {
    id: `${type}-sample-${index}`,
    candidateId,
    name: `Candidate ${index}`,
    email: `candidate${index}@example.com`,
    formData: {
      sampleField: `${type} data ${index}`,
      candidateId,
    },
    status: "Pending",
  };
}

function buildOnboardingSubmission(index: number) {
  return {
    id: `onboarding-sample-${index}`,
    name: `Candidate ${index}`,
    email: `candidate${index}@example.com`,
    department: index === 1 ? "HR" : "Engineering",
    formData: {
      position: "HR Coordinator",
      startDate: "2026-06-01",
      salary: "50000",
    },
    status: "Pending",
  };
}

async function main() {
  console.log("Start seeding...");

  // Must exist before ANY other model's organizationId default("default-org")
  // FK can resolve - see docs/reference/local-server-setup.md.
  //
  // The config fields below (employeeCodePrefix, weekOffDays, shift
  // defaults) are tenant #1's real settings (Sukhakarta: 6-day week,
  // Thursday off, 09:30-18:00 office hours) - editable later through
  // Company Settings, not hardcoded product behaviour. A different
  // customer onboarded through that same screen gets their own values.
  const orgConfig = {
    name: "Sukhakarta Engineering",
    employeeCodePrefix: "SK",
    weekOffDays: [4], // Thursday (ISO weekday: 1=Mon..7=Sun)
    defaultShiftStartTime: "09:30",
    defaultShiftEndTime: "18:00",
    defaultGraceMinutes: 15,
    defaultMinDailyHours: 8,
  };
  await prisma.organization.upsert({
    where: { id: DEFAULT_ORG_ID },
    // update, not {}: this org row already existed before this config was
    // added to the schema, so a plain upsert would silently no-op on an
    // existing install and leave it stuck on schema defaults forever.
    update: orgConfig,
    create: { id: DEFAULT_ORG_ID, slug: "default", ...orgConfig },
  });

  // Factory-floor shift profiles (Laser / Machine Shop run two 12h shifts;
  // Admin/HR/Finance/etc staff just use the org's default office shift
  // above and never need a ShiftProfile at all). The night shift's
  // crossesMidnight flag is what fixes the original day/night boundary
  // bug - see the comment above resolveShiftForDay() in
  // biometricAttendance.service.ts.
  const dayShift = await prisma.shiftProfile.upsert({
    where: { organizationId_name: { organizationId: DEFAULT_ORG_ID, name: "Day Shift" } },
    update: {},
    create: {
      organizationId: DEFAULT_ORG_ID,
      name: "Day Shift",
      type: "DAY",
      startTime: "08:00",
      endTime: "20:00",
      crossesMidnight: false,
      graceMinutes: 15,
      minDailyHours: 11,
    },
  });
  const nightShift = await prisma.shiftProfile.upsert({
    where: { organizationId_name: { organizationId: DEFAULT_ORG_ID, name: "Night Shift" } },
    update: {},
    create: {
      organizationId: DEFAULT_ORG_ID,
      name: "Night Shift",
      type: "NIGHT",
      startTime: "20:00",
      endTime: "08:00",
      crossesMidnight: true,
      graceMinutes: 15,
      minDailyHours: 11,
    },
  });

  // Manpower contractors: Sukhakarta tracks their workers' attendance for
  // billing (man-days present + OT hours) but pays the contractor a lump
  // sum, never the individual worker - see Contractor model comment.
  // Rates below are placeholders; edit the real figures in Company Settings.
  const shivanya = await prisma.contractor.upsert({
    where: { organizationId_name: { organizationId: DEFAULT_ORG_ID, name: "Shivanya Enterprises" } },
    update: {},
    create: {
      organizationId: DEFAULT_ORG_ID,
      name: "Shivanya Enterprises",
      billingType: "MAN_DAY_PLUS_OT",
      ratePerManDay: 700,
      otRatePerHour: 100,
    },
  });
  const swami = await prisma.contractor.upsert({
    where: { organizationId_name: { organizationId: DEFAULT_ORG_ID, name: "Swami Manpower" } },
    update: {},
    create: {
      organizationId: DEFAULT_ORG_ID,
      name: "Swami Manpower",
      billingType: "MAN_DAY_PLUS_OT",
      ratePerManDay: 700,
      otRatePerHour: 100,
    },
  });

  // One-time migration off the old EPC department list: delete any
  // department (and the seeded admin login that belonged to it) that isn't
  // in the current list, so a renamed-but-same-name department (e.g. the
  // old "dept-fin"/Finance -> new "dept-finance"/Finance) doesn't collide
  // with the @@unique([organizationId, name]) constraint on create.
  const currentDeptIds = new Set(departmentsData.map((d) => d.id));
  const staleDepartments = await prisma.department.findMany({
    where: { organizationId: DEFAULT_ORG_ID, id: { notIn: [...currentDeptIds] } },
  });
  if (staleDepartments.length > 0) {
    const staleIds = staleDepartments.map((d) => d.id);
    console.log(`Removing ${staleIds.length} department(s) from the old EPC list: ${staleIds.join(", ")}`);
    const staleUsers = await prisma.user.findMany({ where: { organizationId: DEFAULT_ORG_ID, department_id: { in: staleIds } }, select: { id: true } });
    const staleUserIds = staleUsers.map((u) => u.id);
    // Personalization has no cascade from User (onDelete defaults to
    // Restrict) - must go first or the user delete below fails.
    await prisma.personalization.deleteMany({ where: { user_id: { in: staleUserIds } } });
    await prisma.user.deleteMany({ where: { organizationId: DEFAULT_ORG_ID, department_id: { in: staleIds } } });
    await prisma.department.deleteMany({ where: { organizationId: DEFAULT_ORG_ID, id: { in: staleIds } } });
  }

  const departments = await Promise.all(
    departmentsData.map((department) =>
      prisma.department.upsert({
        where: { organizationId_id: { organizationId: DEFAULT_ORG_ID, id: department.id } },
        update: {},
        create: department,
      })
    )
  );

  const passwordHash = await bcrypt.hash("123456", 10);

  const users = await Promise.all(
    allUsersData.map((user) =>
      prisma.user.upsert({
        where: { organizationId_email: { organizationId: DEFAULT_ORG_ID, email: user.email } },
        update: {
          employee_id: user.employee_id,
          department_id: departmentsData[user.departmentIndex]?.id,
          password_hash: passwordHash,
          role: user.role,
          is_ceo: user.is_ceo,
        },
        create: {
          email: user.email,
          username: user.username,
          employee_id: user.employee_id,
          department_id: departmentsData[user.departmentIndex]?.id,
          password_hash: passwordHash,
          role: user.role,
          is_ceo: user.is_ceo,
        },
      })
    )
  );


  await Promise.all(
    users.map((user, index) =>
      prisma.personalization.upsert({
        where: { user_id: user.id },
        update: {},
        create: {
          user_id: user.id,
          base_style: "Default",
          warm: "Default",
          enthusiastic: "Default",
          headers_and_lists: "Default",
          emoji: "Default",
          fast_answers: true,
          custom_instructions: `Personalization for ${user.username}`,
          nickname: user.username.split(" ")[0],
          occupation: index === 1 ? "HR" : "Employee",
          more_about_me: "Seeded user data.",
          save_memories: true,
          reference_history: true,
        },
      })
    )
  );

  await Promise.all(
    users.map((user) =>
      prisma.refreshToken.upsert({
        where: { token: `refresh-token-${user.employee_id}` },
        update: {},
        create: {
          token: `refresh-token-${user.employee_id}`,
          user_id: user.id,
          expires_at: new Date(Date.now() + 1000 * 60 * 60 * 24 * 30),
        },
      })
    )
  );

  const chatSessions = await Promise.all(
    users.map((user, index) =>
      prisma.chatSession.upsert({
        where: { id: index + 1 },
        update: {},
        create: {
          id: index + 1,
          user_id: user.id,
          department_id: departments[index % departments.length].id,
          title: `Chat session ${index + 1}`,
          status: "active",
        },
      })
    )
  );

  await Promise.all(
    chatSessions.map((session, index) =>
      prisma.message.upsert({
        where: { id: index + 1 },
        update: {},
        create: {
          id: index + 1,
          session_id: session.id,
          role: index % 2 === 0 ? "user" : "assistant",
          content: { text: `Sample message ${index + 1}` },
        },
      })
    )
  );

  // One-time cleanup: earlier seed runs created a fake Employee row for
  // every department-login account (EMPNO like "ADM-HR", "DIRECTOR-01") -
  // that pattern is unique to this now-removed seed step (no real onboarded
  // employee ever gets an EMPNO in this shape), so it's safe to remove on
  // sight. Cascades to any test attendance/leave data recorded against them.
  await prisma.employee.deleteMany({ where: { OR: [{ EMPNO: { startsWith: "ADM-" } }, { EMPNO: "DIRECTOR-01" }] } });

  // Sample factory-floor workers demonstrating the day/night roster and
  // contractor billing: one direct Machine Shop employee on a rotating
  // shift, one Laser operator supplied by a contractor. Their EMPNOs use
  // the org's configured employeeCodePrefix ("SK"), not a hardcoded "AS".
  const factoryWorkersData = [
    {
      EMPNO: "SK3001",
      name: "Ramesh Kadam",
      department: "Machine Shop",
      designation: "Machine Operator",
      employmentType: "PERMANENT" as const,
      contractorId: null as string | null,
    },
    {
      EMPNO: "SK3002",
      name: "Suresh Jadhav",
      department: "Laser",
      designation: "Laser Operator",
      employmentType: "CONTRACTOR_LABOR" as const,
      contractorId: shivanya.id,
    },
  ];
  await Promise.all(
    factoryWorkersData.map((w) =>
      prisma.employee.upsert({
        where: { EMPNO: w.EMPNO },
        update: {},
        create: {
          EMPNO: w.EMPNO,
          name: w.name,
          nationality: "Indian",
          department: w.department,
          designation: w.designation,
          employmentType: w.employmentType,
          contractorId: w.contractorId,
          presentEmail: `${w.EMPNO.toLowerCase()}@erp.local`,
          created_at: new Date(),
        },
      })
    )
  );

  // Today's roster: Ramesh on the day shift, Suresh on the night shift -
  // the exact scenario that used to straddle the old fixed 05:00 cutoff.
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  await prisma.shiftAssignment.upsert({
    where: { employeeId_date: { employeeId: "SK3001", date: today } },
    update: {},
    create: { organizationId: DEFAULT_ORG_ID, employeeId: "SK3001", date: today, shiftProfileId: dayShift.id },
  });
  await prisma.shiftAssignment.upsert({
    where: { employeeId_date: { employeeId: "SK3002", date: today } },
    update: {},
    create: { organizationId: DEFAULT_ORG_ID, employeeId: "SK3002", date: today, shiftProfileId: nightShift.id },
  });
  void swami; // seeded for Company Settings' contractor list even though no sample employee uses it yet

  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      prisma.onboardingSubmission.upsert({
        where: { id: `onboarding-sample-${index + 1}` },
        update: {},
        create: buildOnboardingSubmission(index + 1),
      })
    )
  );

  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      prisma.eSISubmission.upsert({
        where: { id: `esi-sample-${index + 1}` },
        update: {},
        create: {
          ...buildSubmission("esi", index + 1, `CAND00${index + 1}`),
          formData: {
            employeeContribution: "1.75%",
            employerContribution: "4.75%",
          },
        },
      })
    )
  );

  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      prisma.ePFSubmission.upsert({
        where: { id: `epf-sample-${index + 1}` },
        update: {},
        create: {
          ...buildSubmission("epf", index + 1, `CAND00${index + 1}`),
          formData: {
            uan: `1234567890${index}`,
            nomination: "Spouse",
          },
        },
      })
    )
  );

  await Promise.all(
    Array.from({ length: 10 }, (_, index) =>
      prisma.nominationSubmission.upsert({
        where: { id: `nomination-sample-${index + 1}` },
        update: {},
        create: {
          ...buildSubmission("nomination", index + 1, `CAND00${index + 1}`),
          formData: {
            nomineeName: "Spouse",
            relationship: "Wife",
            sharePercentage: "100%",
          },
        },
      })
    )
  );

  // No PMG projects are seeded: the old EPC company's actual named client
  // projects (CEAT Nagpur, M&M Nagpur/Chakan, Prologis KV) used to be
  // hardcoded here, which is exactly the kind of one-customer-specific data
  // this product must never carry into a new tenant. Any customer that uses
  // the PMG module creates their own real projects through the app. Best
  // effort: some other table may still reference these old rows (Restrict
  // FKs) from earlier manual testing - don't fail the whole seed over it.
  try {
    await prisma.pmgProject.deleteMany({ where: { projectId: { in: ["1002", "1007", "1006", "1008"] } } });
  } catch (err) {
    console.warn("Could not remove old EPC-client PMG projects (likely still referenced elsewhere) - leaving them:", (err as Error).message);
  }

  console.log("Resetting auto-increment sequences for ChatSession and Message...");
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('\"ChatSession\"', 'id'), coalesce(max(id), 0) + 1, false) FROM \"ChatSession\"`
  );
  await prisma.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('\"Message\"', 'id'), coalesce(max(id), 0) + 1, false) FROM \"Message\"`
  );

  console.log("Seeding finished.");
  console.log("");
  console.log("Logins (all password 123456):");
  for (const u of allUsersData) {
    console.log(`  ${u.email}${u.is_ceo ? "  (director / CEO)" : ""}`);
  }
}


main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
