import { useEffect, useState } from "react";
import PageContainer from "../shell/PageContainer";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

interface Table { title: string; columns: string[]; rows: (string | number)[][] }

/** Excel opens this; a leading = + - @ is quoted so a name can never run as a formula. */
function download(t: Table) {
  const cell = (v: string | number) => { const s = String(v); return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`; };
  const url = URL.createObjectURL(new Blob(["﻿" + [t.columns, ...t.rows].map((r) => r.map(cell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = `${t.title.replace(/\s*\(.*$/, "").replace(/\W+/g, "-").toLowerCase()}.csv`; a.click();
  URL.revokeObjectURL(url);
}

export default function HrMisPage() {
  const [tables, setTables] = useState<Table[] | null>(null);
  useEffect(() => { request<any>("/hr-overview/reports").then((r) => setTables(r.tables)).catch((e) => notify.error(e instanceof Error ? e.message : "Could not load.")); }, []);
  return (
    <PageContainer title="HR monthly MIS">
      {!tables ? <p className="text-body text-muted-foreground">Loading...</p> : (
        <div className="grid gap-4 lg:grid-cols-2">
          {tables.map((t) => (
            <section key={t.title} className="rounded-field border border-border p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-section font-semibold text-foreground">{t.title}</h3>
                <Button variant="ghost" disabled={!t.rows.length} onClick={() => download(t)}>Download</Button>
              </div>
              {!t.rows.length ? <p className="text-body text-muted-foreground">Nothing to show.</p> : (
                <div className="max-h-64 overflow-auto">
                  <table className="w-full text-body">
                    <thead><tr className="border-b border-border text-left text-meta text-muted-foreground">{t.columns.map((c) => <th key={c} className="py-1 pr-3">{c}</th>)}</tr></thead>
                    <tbody>{t.rows.map((r, i) => <tr key={i} className="border-b border-border last:border-0">{r.map((v, k) => <td key={k} className="py-1 pr-3">{v}</td>)}</tr>)}</tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
