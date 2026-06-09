const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'chat.tsx');
let content = fs.readFileSync(filePath, 'utf8');

const oldTable = `                            <table className="w-full text-sm border-collapse">
                              <thead>
                                <tr style={{ backgroundColor: "#010073" }}>
                                  {message.tableData.headers.map((h, i) => (
                                    <th key={i} className="px-4 py-3 text-left text-white font-medium whitespace-nowrap" style={{ fontFamily: "Montserrat, sans-serif" }}>{h}</th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {message.tableData.rows.map((row, ri) => (
                                  <tr key={ri} className="border-t border-border hover:bg-secondary transition-colors" style={{ backgroundColor: ri % 2 === 0 ? "transparent" : "var(--secondary)" }}>
                                    {row.map((cell, ci) => {
                                      const headerLabel = message.tableData?.headers[ci] ?? "";
                                      const rawRow = message.tableData?.rawRows?.[ri] ?? [];
                                      const isEmployeeNameColumn = message.employeeTable && /^(employee name|name)$/i.test(headerLabel);
                                      const idColumnIndex = message.tableData?.headers.findIndex((h) => /emp\\s*no|empno|employee\\s*number|employee\\s*id|emp\\s*id/i.test(h)) ?? -1;
                                      const rawEmpId = idColumnIndex >= 0 ? rawRow[idColumnIndex] : null;
                                      const fallbackEmpId = idColumnIndex >= 0 ? row[idColumnIndex] : null;
                                      const empId = rawEmpId ?? fallbackEmpId;
                                      const safeEmpId = empId == null ? "" : String(empId).trim();

                                      return (
                                        <td key={ci} className="px-4 py-3 text-foreground whitespace-nowrap">
                                          {isEmployeeNameColumn && safeEmpId ? (
                                            <button
                                              type="button"
                                              className="font-medium hover:underline cursor-pointer transition-colors text-primary text-left"
                                              style={{ textDecoration: "underline" }}
                                              onClick={() =>
                                                navigate(\`/employee/\${encodeURIComponent(safeEmpId)}\`, {
                                                  state: { fromChat: true, chatId: currentChatId ?? chatSessionId ?? null },
                                                })
                                              }
                                            >
                                              {cell}
                                            </button>
                                          ) : ci === 0 ? (
                                            <span className="font-medium text-foreground">{cell}</span>
                                          ) : (
                                            cell
                                          )}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>`;

const newTable = `                            <table className="w-full text-sm border-collapse">
                              <tbody>
                                {message.tableData.headers.map((h, i) => (
                                  <tr key={i} className="border-t border-border hover:bg-secondary transition-colors" style={{ backgroundColor: i % 2 === 0 ? "transparent" : "var(--secondary)" }}>
                                    <th className="px-4 py-3 text-left text-white font-medium whitespace-nowrap w-1/3 border-r border-border" style={{ backgroundColor: "#010073", fontFamily: "Montserrat, sans-serif" }}>
                                      {h}
                                    </th>
                                    {message.tableData.rows.map((row, ri) => {
                                      const cell = row[i];
                                      const headerLabel = h;
                                      const rawRow = message.tableData?.rawRows?.[ri] ?? [];
                                      const isEmployeeNameColumn = message.employeeTable && /^(employee name|name)$/i.test(headerLabel);
                                      const idColumnIndex = message.tableData?.headers.findIndex((hd) => /emp\\s*no|empno|employee\\s*number|employee\\s*id|emp\\s*id/i.test(hd)) ?? -1;
                                      const rawEmpId = idColumnIndex >= 0 ? rawRow[idColumnIndex] : null;
                                      const fallbackEmpId = idColumnIndex >= 0 ? row[idColumnIndex] : null;
                                      const empId = rawEmpId ?? fallbackEmpId;
                                      const safeEmpId = empId == null ? "" : String(empId).trim();

                                      return (
                                        <td key={ri} className="px-4 py-3 text-foreground whitespace-nowrap">
                                          {isEmployeeNameColumn && safeEmpId ? (
                                            <button
                                              type="button"
                                              className="font-medium hover:underline cursor-pointer transition-colors text-primary text-left"
                                              style={{ textDecoration: "underline" }}
                                              onClick={() =>
                                                navigate(\`/employee/\${encodeURIComponent(safeEmpId)}\`, {
                                                  state: { fromChat: true, chatId: currentChatId ?? chatSessionId ?? null },
                                                })
                                              }
                                            >
                                              {cell}
                                            </button>
                                          ) : (
                                            cell
                                          )}
                                        </td>
                                      );
                                    })}
                                  </tr>
                                ))}
                              </tbody>
                            </table>`;

if (content.includes('<thead>\n                                <tr style={{ backgroundColor: "#010073" }}>')) {
  content = content.replace(oldTable, newTable);
  fs.writeFileSync(filePath, content);
  console.log('patched');
} else {
  console.log('could not find block');
}
