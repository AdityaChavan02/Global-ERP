const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'chat.tsx');
let content = fs.readFileSync(filePath, 'utf8');

const helperFunction = `
const formatCellData = (cellData: any) => {
  if (typeof cellData !== "string") return cellData;
  const str = cellData.trim();
  if ((str.startsWith("[") && str.endsWith("]")) || (str.startsWith("{") && str.endsWith("}"))) {
    try {
      const parsed = JSON.parse(str);
      if (Array.isArray(parsed)) {
        if (parsed.length === 0) return "N/A";
        return parsed.map((item) => {
          if (typeof item === "object" && item !== null) {
            return Object.entries(item)
              .map(([k, v]) => \`\${k.charAt(0).toUpperCase() + k.slice(1)}: \${v}\`)
              .join(" | ");
          }
          return String(item);
        }).join("\\n");
      } else if (typeof parsed === "object" && parsed !== null) {
        return Object.entries(parsed)
          .map(([k, v]) => \`\${k.charAt(0).toUpperCase() + k.slice(1)}: \${v}\`)
          .join(" | ");
      }
    } catch (e) {
      return cellData;
    }
  }
  return cellData;
};
`;

if (!content.includes('const formatCellData =')) {
  content = content.replace('export default function Chat', helperFunction + '\nexport default function Chat');
  fs.writeFileSync(filePath, content);
  console.log('injected formatCellData into chat.tsx');
} else {
  console.log('formatCellData already in chat.tsx');
}

const exportPath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'TableExportMenu.tsx');
let exportContent = fs.readFileSync(exportPath, 'utf8');

if (!exportContent.includes('const formatCellData =')) {
  exportContent = exportContent.replace('export default function TableExportMenu', helperFunction + '\nexport default function TableExportMenu');
  fs.writeFileSync(exportPath, exportContent);
  console.log('injected formatCellData into TableExportMenu.tsx');
} else {
  console.log('formatCellData already in TableExportMenu.tsx');
}
