import { request } from "../services/apiClient";

/** Money matters go to the finance person; everything else to HR. */
const FINANCE = /payroll|payslip|salary|reimburse|settlement|advance|arrear|gratuity|travel|claim|billing|collection/i;

/** Where "Reply in chat" goes: the management chat, with the person who handles this notice already named. */
export async function chatAbout(n: { type?: string; title: string; relatedEntityType?: string | null }): Promise<string> {
  const area = FINANCE.test(`${n.type ?? ""} ${n.relatedEntityType ?? ""} ${n.title}`) ? "finance" : "hr";
  const params = new URLSearchParams({ about: n.title.slice(0, 120) });
  try {
    const r = await request<{ empno: string }>(`/team-chat/contact?area=${area}`);
    if (r.empno) params.set("to", r.empno);
  } catch { /* still open the chat, without a name */ }
  return `/chat?${params}`;
}
