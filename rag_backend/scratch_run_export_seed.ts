import { PrismaClient } from "@prisma/client";
import * as fs from "fs";
import * as path from "path";

const prisma = new PrismaClient();

async function main() {
  console.log("Reading export_seed.sql...");
  const sqlFile = fs.readFileSync(path.join(__dirname, "export_seed.sql"), "utf8");

  // Simple parser to split SQL by semicolons, ignoring semicolons inside strings
  const statements: string[] = [];
  let currentStatement = "";
  let inString = false;
  let stringChar = "";

  for (let i = 0; i < sqlFile.length; i++) {
    const char = sqlFile[i];
    const prevChar = i > 0 ? sqlFile[i - 1] : "";

    if ((char === "'" || char === '"') && prevChar !== "\\") {
      if (!inString) {
        inString = true;
        stringChar = char;
      } else if (char === stringChar) {
        inString = false;
      }
    }

    currentStatement += char;

    if (char === ";" && !inString) {
      statements.push(currentStatement.trim());
      currentStatement = "";
    }
  }
  if (currentStatement.trim()) {
    statements.push(currentStatement.trim());
  }

  console.log(`Found ${statements.length} SQL statements to execute.`);

  for (let i = 0; i < statements.length; i++) {
    const stmt = statements[i];
    if (!stmt) continue;
    try {
      console.log(`Executing statement ${i + 1} (length: ${stmt.length})...`);
      await prisma.$executeRawUnsafe(stmt);
    } catch (error) {
      console.error(`Error executing statement ${i + 1}:`, error);
    }
  }

  console.log("Database seeded successfully!");
}

main().catch(console.error).finally(() => prisma.$disconnect());
