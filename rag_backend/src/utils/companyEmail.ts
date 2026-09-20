// {{ORGANIZATION_NAME}} company-email generation.
//
// Primary format:  <firstname>.<surname-initial>@example.com
// On collision:    <surname-initial>.<firstname>@example.com
// Still colliding:  a numeric suffix on the primary form.
//
// `isTaken` is an async predicate (usually a User.email lookup).

const DOMAIN = "example.com";

function slug(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "") // strip combining diacritics
    .replace(/[^a-z0-9]+/g, "");
}

/** Split a full name into { first, surnameInitial }. */
function parts(fullName: string): { first: string; surnameInitial: string } {
  const tokens = fullName.trim().split(/\s+/).filter(Boolean);
  const first = slug(tokens[0] ?? "user");
  const last = tokens.length > 1 ? slug(tokens[tokens.length - 1]) : "";
  return { first: first || "user", surnameInitial: (last[0] ?? "x") };
}

export async function generateCompanyEmail(
  fullName: string,
  isTaken: (email: string) => Promise<boolean>,
): Promise<string> {
  const { first, surnameInitial } = parts(fullName);

  const primary = `${first}.${surnameInitial}@${DOMAIN}`;
  if (!(await isTaken(primary))) return primary;

  const flipped = `${surnameInitial}.${first}@${DOMAIN}`;
  if (!(await isTaken(flipped))) return flipped;

  for (let n = 2; n < 100; n++) {
    const numbered = `${first}.${surnameInitial}${n}@${DOMAIN}`;
    if (!(await isTaken(numbered))) return numbered;
  }
  // extremely unlikely; fall back to a timestamped local part
  return `${first}.${surnameInitial}.${Date.now().toString(36)}@${DOMAIN}`;
}
