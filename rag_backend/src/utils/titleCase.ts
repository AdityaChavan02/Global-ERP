/** Capitalises the first letter of every word (also after "/" and "-"); the rest of each word is left as typed. */
export function titleCaseRole(input: string): string {
    return String(input ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .replace(/(^|[\s/\-(])([a-z])/g, (_m, pre: string, ch: string) => pre + ch.toUpperCase());
}

export const roleTitleKey = (title: string) => titleCaseRole(title).toLowerCase();
