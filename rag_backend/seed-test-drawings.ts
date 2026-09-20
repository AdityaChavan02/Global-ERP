import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  try {
    console.log("Cleaning existing PMG data...");
    await prisma.pmgScrumTask.deleteMany({});
    await prisma.pmgDeliverable.deleteMany({});
    await prisma.pmgProject.deleteMany({});
    console.log("✓ Existing PMG data cleared.");

    console.log("Seeding PMG Projects...");
    const projects = [
      { projectId: "1002", projectName: "CEAT Nagpur" },
      { projectId: "1007", projectName: "M&M Nagpur" },
      { projectId: "1006", projectName: "M&M Chakan" },
      { projectId: "1008", projectName: "Prologis KV" },
    ];

    for (const p of projects) {
      await prisma.pmgProject.create({
        data: {
          projectId: p.projectId,
          projectName: p.projectName,
          architecture: 0,
          structural: 0,
          mechanical: 0,
          electrical: 0,
          pheFf: 0,
          totalDrawings: 0,
        },
      });
    }
    console.log("✓ Projects seeded.");

    const today = new Date();
    
    // Helper to format date as YYYY-MM-DD
    const formatDate = (date: Date) => date.toISOString().split("T")[0];

    const pastDate3 = new Date(); pastDate3.setDate(today.getDate() - 3);
    const pastDate7 = new Date(); pastDate7.setDate(today.getDate() - 7);
    const pastDate10 = new Date(); pastDate10.setDate(today.getDate() - 10);
    const futureDate5 = new Date(); futureDate5.setDate(today.getDate() + 5);
    const futureDate12 = new Date(); futureDate12.setDate(today.getDate() + 12);

    console.log("Seeding Deliverables (Drawings)...");
    const deliverables = [
      // --- Project 1007: M&M Nagpur ---
      {
        projectId: "1007",
        projectName: "M&M Nagpur",
        drawingNo: "1007-CLT-00-AR-001-DWG-R0",
        description: "Master Layout & Boundary Plan",
        department: "Architecture",
        deadline: formatDate(pastDate7),
        status: "Pending", // Overdue
        deadlineSetBy: "Architecture HOD",
      },
      {
        projectId: "1007",
        projectName: "M&M Nagpur",
        drawingNo: "1007-CLT-01-AR-002-DWG-R1",
        description: "Production Area 1 Partition Details",
        department: "Architecture",
        deadline: formatDate(futureDate5),
        status: "In Progress",
        deadlineSetBy: "Architecture HOD",
      },
      {
        projectId: "1007",
        projectName: "M&M Nagpur",
        drawingNo: "1007-CLT-00-AR-003-GFC-A",
        description: "Main Admin Building Layout",
        department: "Architecture",
        deadline: formatDate(pastDate3),
        status: "Approved", // Completed
        deadlineSetBy: "Architecture HOD",
      },
      {
        projectId: "1007",
        projectName: "M&M Nagpur",
        drawingNo: "1007-CLT-00-ST-001-DWG-R0",
        description: "Foundation Excavation Drawing",
        department: "Structural",
        deadline: formatDate(pastDate10),
        status: "Issued", // Completed
        deadlineSetBy: "Structural HOD",
      },
      {
        projectId: "1007",
        projectName: "M&M Nagpur",
        drawingNo: "1007-CLT-05-ME-001-DWG-R0",
        description: "HVAC Plant Layout Plan",
        department: "Mechanical",
        deadline: formatDate(pastDate3),
        status: "Pending", // Overdue
        deadlineSetBy: "Mechanical HOD",
      },
      {
        projectId: "1007",
        projectName: "M&M Nagpur",
        drawingNo: "1007-CLT-12-EL-001-SLD-R0",
        description: "Main Substation Single Line Diagram",
        department: "Electrical",
        deadline: formatDate(futureDate12),
        status: "Pending",
        deadlineSetBy: "Electrical HOD",
      },

      // --- Project 1002: CEAT Nagpur ---
      {
        projectId: "1002",
        projectName: "CEAT Nagpur",
        drawingNo: "1002-CEAT-02-ST-001-DWG-R0",
        description: "Machine Foundation Anchoring Layout",
        department: "Structural",
        deadline: formatDate(pastDate10),
        status: "In Progress", // Overdue (10 days)
        deadlineSetBy: "Structural HOD",
      },
      {
        projectId: "1002",
        projectName: "CEAT Nagpur",
        drawingNo: "1002-CEAT-00-PL-001-DWG-R0",
        description: "Water Drainage Outlet Connection Details",
        department: "PHE&FF",
        deadline: formatDate(pastDate7),
        status: "Pending", // Overdue (7 days)
        deadlineSetBy: "PHE&FF HOD",
      },
      {
        projectId: "1002",
        projectName: "CEAT Nagpur",
        drawingNo: "1002-CEAT-00-EL-001-DWG-A",
        description: "Lighting & Power Layout",
        department: "Electrical",
        deadline: formatDate(pastDate3),
        status: "Approved", // Completed
        deadlineSetBy: "Electrical HOD",
      },

      // --- Project 1008: Prologis KV ---
      {
        projectId: "1008",
        projectName: "Prologis KV",
        drawingNo: "1008-PROLO-06-ME-001-DWG-R0",
        description: "Warehouse Ventilation System Plan",
        department: "Mechanical",
        deadline: formatDate(futureDate5),
        status: "Pending",
        deadlineSetBy: "Mechanical HOD",
      },
    ];

    for (const d of deliverables) {
      await prisma.pmgDeliverable.create({
        data: d,
      });
    }
    console.log("✓ Deliverables seeded.");

    // Sync counts to PMG projects
    console.log("Syncing project counts...");
    const dbProjects = await prisma.pmgProject.findMany();
    for (const p of dbProjects) {
      const pId = p.projectId;
      const allD = await prisma.pmgDeliverable.findMany({ where: { projectId: pId } });
      const arch = allD.filter(d => d.department === "Architecture").length;
      const struct = allD.filter(d => d.department === "Structural").length;
      const mech = allD.filter(d => d.department === "Mechanical").length;
      const elec = allD.filter(d => d.department === "Electrical").length;
      const pheFf = allD.filter(d => d.department === "PHE&FF").length;
      const total = allD.length;

      await prisma.pmgProject.update({
        where: { projectId: pId },
        data: {
          architecture: arch,
          structural: struct,
          mechanical: mech,
          electrical: elec,
          pheFf: pheFf,
          totalDrawings: total,
        }
      });
    }
    console.log("✓ Project counts synced.");

    console.log("\n✅ Database successfully seeded for testing!");
    console.log("You can now open the app and view PMG/HOD dashboards.");
  } catch (error) {
    console.error("Error seeding PMG data:", error);
  } finally {
    await prisma.$disconnect();
  }
}

main();
