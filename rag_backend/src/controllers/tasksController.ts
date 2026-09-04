export function formatTaskText(text: string | null | undefined): string {
  if (!text) return "";
  
  // Basic capitalization of first letter of sentence and spacing after period
  let formatted = text
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s+\./g, ".")
    .replace(/\.([a-zA-Z])/g, ". $1");

  if (formatted.length > 0) {
    formatted = formatted.charAt(0).toUpperCase() + formatted.slice(1);
  }

  // Capitalize after periods
  formatted = formatted.replace(/(?:^|\.\s+)([a-z])/g, (match) => match.toUpperCase());

  return formatted;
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
