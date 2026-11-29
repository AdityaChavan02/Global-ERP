/** A person is mentioned by writing their name: the full name, or a first name only one person has. */
export function findMentions(text: string, people: { empno: string; name: string }[]): { empno: string; text: string }[] {
    const plain = (n: string) => n.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    const firsts = new Map<string, number>();
    for (const p of people) {
        const f = plain(p.name).split(" ")[0]?.toLowerCase();
        if (f) firsts.set(f, (firsts.get(f) ?? 0) + 1);
    }
    const candidates: { empno: string; name: string }[] = [];
    for (const p of people) {
        const full = plain(p.name);
        if (!full) continue;
        candidates.push({ empno: p.empno, name: full });
        const first = full.split(" ")[0];
        if (first !== full && first.length >= 3 && firsts.get(first.toLowerCase()) === 1) candidates.push({ empno: p.empno, name: first });
    }
    candidates.sort((a, b) => b.name.length - a.name.length);

    const found: { empno: string; text: string; at: number; end: number }[] = [];
    for (const c of candidates) {
        const escaped = c.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+");
        const re = new RegExp(`(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?![\\p{L}\\p{M}\\p{N}])`, "giu");
        let m: RegExpExecArray | null;
        while ((m = re.exec(text))) {
            const at = m.index, end = at + m[0].length;
            if (!found.some((f) => at < f.end && end > f.at)) found.push({ empno: c.empno, text: m[0], at, end });
        }
    }
    const seen = new Set<string>();
    return found.sort((a, b) => a.at - b.at).filter((f) => !seen.has(f.empno) && !!seen.add(f.empno)).map(({ empno, text: t }) => ({ empno, text: t }));
}
