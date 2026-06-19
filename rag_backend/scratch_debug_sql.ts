import * as fs from "fs";
import * as path from "path";

function main() {
  const sqlFile = fs.readFileSync(path.join(__dirname, "export_seed.sql"), "utf8");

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

  console.log(`Found ${statements.length} statements.`);
  statements.forEach((stmt, idx) => {
    console.log(`\n--- Statement ${idx + 1} (length: ${stmt.length}) ---`);
    console.log(stmt.substring(0, 300) + (stmt.length > 300 ? "..." : ""));
  });
}

main();
