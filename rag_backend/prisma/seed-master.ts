import { PrismaClient } from "@prisma/client";
import fs from "fs";
import bcrypt from "bcrypt";

const prisma = new PrismaClient();
const data = JSON.parse(fs.readFileSync("prisma/master_sheet.json", "utf8"));

async function main() {
  const password_hash = await bcrypt.hash("123456", 10);
  let count = 0;

  for (const row of data) {
    if (!row[2] || row[2] === "nan" || row[2] === "Total") continue;
    
    const srNo = String(row[1]).replace(".0", "").trim();
    if (!srNo || srNo === "nan") continue;
    
    const empno = "EMP" + srNo.padStart(3, "0");
    const name = row[2].trim();
    const department = row[3] !== "nan" ? row[3].trim() : "General";
    let doj = row[4] !== "nan" ? new Date(row[4]) : new Date();
    if (isNaN(doj.getTime())) doj = new Date();
    const designation = row[6] !== "nan" ? row[6].trim() : "Employee";
    const email = name.toLowerCase().replace(/[^a-z0-9]/g, "") + "@erp.local";

    console.log("Seeding:", empno, name);

    // Upsert Employee
    await prisma.employee.upsert({
      where: { EMPNO: empno },
      update: {
        name,
        department,
        dateOfJoining: doj,
      },
      create: {
        EMPNO: empno,
        name,
        department,
        dateOfJoining: doj,
      }
    });

    // Upsert User
    const existingUser = await prisma.user.findFirst({ where: { email } });
    if (!existingUser) {
      await prisma.user.create({
        data: {
          employee_id: empno,
          username: name.replace(/[^a-zA-Z0-9]/g, ""),
          email: email,
          password_hash,
          role: "JUNIOR"
        }
      });
    }
    count++;
  }
  console.log("Seeded " + count + " employees from master sheet.");
}

main()
  .catch(e => console.error(e))
  .finally(() => prisma.$disconnect());
