/**
 * Light, non-destructive normalisation of a task title / description:
 * trims and collapses runs of whitespace. Deliberately does NOT change
 * casing or punctuation - "fix API.updateUser" must stay as typed. If the
 * product later wants true grammar correction, wire it as an explicit,
 * reviewable step, not a silent rewrite on every write.
 */
export function formatTaskText(text: string | null | undefined): string {
  if (!text) return "";
  return text.trim().replace(/\s+/g, " ");
}

export function determineTaskType(title: string, description: string | null): string {
  const text = `${title} ${description || ""}`.toLowerCase();
  
  if (/\b(doc|docs|documentation|readme|wiki)\b/.test(text)) {
    return "Documentation";
  }
  if (/\b(draft|drafting|write|author)\b/.test(text)) {
    return "Drafting";
  }
  if (/\b(code|coding|dev|bug|fix|implement|refactor|feature|api)\b/.test(text)) {
    return "Coding";
  }
  if (/\b(test|testing|qa|verify)\b/.test(text)) {
    return "Testing";
  }
  if (/\b(design|ui|ux|mockup)\b/.test(text)) {
    return "Design";
  }
  
  return "General";
}
