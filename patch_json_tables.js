const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'chat.tsx');
let content = fs.readFileSync(filePath, 'utf8');

const helperFunction = `const formatCellData = (cellData: any) => {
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
};`;

if (!content.includes('const formatCellData =')) {
  // inject helper at the top level, e.g. after imports
  content = content.replace(/(import .*?\n\n)/, "$1" + helperFunction + "\n\n");
}

// Now replace `{cell}` with `{formatCellData(cell)}` and `whitespace-nowrap` with `whitespace-pre-wrap text-sm leading-relaxed max-w-[400px]` in chat.tsx table cell rendering
// In chat.tsx, there are two table sections (one for length === 1, one for length > 1)

// Update vertical layout td
content = content.replace(
  /<td key={ri} className="px-4 py-3 text-foreground whitespace-nowrap">([\s\S]*?)<\/td>/g,
  (match, inner) => {
     let newInner = inner.replace(/\{cell\}/g, '{formatCellData(cell)}');
     newInner = newInner.replace(/\bcell\b/g, 'formatCellData(cell)');
     // Only replace the fallback bare `cell` to `{formatCellData(cell)}`
     if (newInner.includes(') : (\n                                              cell\n                                            )')) {
         newInner = newInner.replace(') : (\n                                              cell\n                                            )', ') : (\n                                              formatCellData(cell)\n                                            )');
     }
     if (newInner.includes(') : ci === 0 ? (\n                                              <span className="font-medium text-foreground">{cell}</span>\n                                            ) : (\n                                              cell\n                                            )')) {
         newInner = newInner.replace(') : ci === 0 ? (\n                                              <span className="font-medium text-foreground">{cell}</span>\n                                            ) : (\n                                              cell\n                                            )', ') : ci === 0 ? (\n                                              <span className="font-medium text-foreground">{formatCellData(cell)}</span>\n                                            ) : (\n                                              formatCellData(cell)\n                                            )');
     }

     return `<td key={ri} className="px-4 py-3 text-foreground whitespace-pre-wrap leading-relaxed max-w-[500px] break-words">\n${newInner}</td>`;
  }
);

// We need to do the same for the horizontal layout (length > 1) which uses <td key={ci} ...>
content = content.replace(
  /<td key={ci} className="px-4 py-3 text-foreground whitespace-nowrap">([\s\S]*?)<\/td>/g,
  (match, inner) => {
     let newInner = inner.replace(/\{cell\}/g, '{formatCellData(cell)}');
     
     if (newInner.includes(') : ci === 0 ? (\n                                              <span className="font-medium text-foreground">{cell}</span>\n                                            ) : (\n                                              cell\n                                            )')) {
         newInner = newInner.replace(') : ci === 0 ? (\n                                              <span className="font-medium text-foreground">{cell}</span>\n                                            ) : (\n                                              cell\n                                            )', ') : ci === 0 ? (\n                                              <span className="font-medium text-foreground">{formatCellData(cell)}</span>\n                                            ) : (\n                                              formatCellData(cell)\n                                            )');
     }
     return `<td key={ci} className="px-4 py-3 text-foreground whitespace-pre-wrap leading-relaxed max-w-[300px] break-words">\n${newInner}</td>`;
  }
);

fs.writeFileSync(filePath, content);

// Also patch TableExportMenu.tsx
const exportPath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'TableExportMenu.tsx');
let exportContent = fs.readFileSync(exportPath, 'utf8');

if (!exportContent.includes('const formatCellData =')) {
  exportContent = exportContent.replace(/(import .*?\n\n)/, "$1" + helperFunction + "\n\n");
}

exportContent = exportContent.replace(/\$\{tableData\.rows\[0\]\[i\]\}/g, '${formatCellData(tableData.rows[0][i])}');
exportContent = exportContent.replace(/\$\{cell\}/g, '${formatCellData(cell)}');
exportContent = exportContent.replace(/\[h, tableData\.rows\[0\]\[i\]\]/g, '[h, formatCellData(tableData.rows[0][i])]');
exportContent = exportContent.replace(/row\.map\(cell =>/g, 'row.map(cell => formatCellData(cell)).map(cell =>');

// For CSV escape function, we should format before escaping
exportContent = exportContent.replace(/row\.map\(escape\)/g, 'row.map(formatCellData).map(escape)');

// For Word HTML style, make sure we use whitespace-pre-wrap so newlines are respected
exportContent = exportContent.replace(/table { border-collapse: collapse; width: 100%; font-size: 10pt; }/g, 'table { border-collapse: collapse; width: 100%; font-size: 10pt; }\n            td { white-space: pre-wrap; }');
exportContent = exportContent.replace(/table { width: 100%; border-collapse: collapse; font-size: 10px; }/g, 'table { width: 100%; border-collapse: collapse; font-size: 10px; }\n            td { white-space: pre-wrap; }');

fs.writeFileSync(exportPath, exportContent);
console.log('patched both');
