const fs = require('fs');
const path = require('path');

const filePath = path.join(__dirname, 'Frontend', 'src', 'app', 'components', 'hrms', 'OnboardingHrms.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// Replace Onboarding form pill
content = content.replace(
  /<span className=\{\`inline-flex items-center px-2 py-0\.5 rounded-field text-caption font-medium border max-w-max \$\{row\.submission\.status === "Saved" \? "bg-good-soft text-good border-good\/20" : "bg-warn-soft text-warn border-warn\/20"\}\`\}>\s*\{row\.submission\.status === "Saved" \? "Saved to Master" : "Submitted"\}\s*<\/span>/,
  '<StatusDot state={row.submission.status === "Saved" ? "done" : "pending"} label={row.submission.status === "Saved" ? "Saved to Master" : "Submitted"} />'
);

// Replace Pending form pills
content = content.replace(
  /<span className="inline-flex items-center px-2 py-0\.5 rounded-field text-caption bg-muted text-muted-foreground border border-border">\s*Pending Form\s*<\/span>/g,
  '<StatusDot state="none" label="Pending Form" />'
);

// Replace ESI form pill
content = content.replace(
  /<span className=\{\`inline-flex items-center px-2 py-0\.5 rounded-field text-caption font-medium border max-w-max \$\{row\.esiForm\?\.status === "Approved" \? "bg-good-soft text-good border-good\/20" : "bg-warn-soft text-warn border-warn\/20"\}\`\}>\s*\{row\.esiForm\?\.status === "Approved" \? "Checked" : "Submitted"\}\s*<\/span>/,
  '<StatusDot state={row.esiForm?.status === "Approved" ? "done" : "pending"} label={row.esiForm?.status === "Approved" ? "Checked" : "Submitted"} />'
);

// Replace EPF form pill
content = content.replace(
  /<span className=\{\`inline-flex items-center px-2 py-0\.5 rounded-field text-caption font-medium border max-w-max \$\{row\.epfForm\?\.status === "Approved" \? "bg-good-soft text-good border-good\/20" : "bg-warn-soft text-warn border-warn\/20"\}\`\}>\s*\{row\.epfForm\?\.status === "Approved" \? "Checked" : "Submitted"\}\s*<\/span>/,
  '<StatusDot state={row.epfForm?.status === "Approved" ? "done" : "pending"} label={row.epfForm?.status === "Approved" ? "Checked" : "Submitted"} />'
);

// Replace Nomination form pill
content = content.replace(
  /<span className=\{\`inline-flex items-center px-2 py-0\.5 rounded-field text-caption font-medium border max-w-max \$\{row\.nomForm\?\.status === "Approved" \? "bg-good-soft text-good border-good\/20" : "bg-warn-soft text-warn border-warn\/20"\}\`\}>\s*\{row\.nomForm\?\.status === "Approved" \? "Checked" : "Submitted"\}\s*<\/span>/,
  '<StatusDot state={row.nomForm?.status === "Approved" ? "done" : "pending"} label={row.nomForm?.status === "Approved" ? "Checked" : "Submitted"} />'
);

// Replace Documents uploaded pill
content = content.replace(
  /<span className="inline-flex items-center px-2 py-0\.5 rounded-field text-caption font-medium border max-w-max bg-good-soft text-good border-good\/20">\s*Uploaded\s*<\/span>/,
  '<StatusDot state="doc" label="Uploaded" />'
);

// Replace Documents pending pill
content = content.replace(
  /<span className="inline-flex items-center px-2 py-0\.5 rounded-field text-caption bg-muted text-muted-foreground border border-border">\s*Pending\s*<\/span>/,
  '<StatusDot state="none" label="Pending" />'
);

fs.writeFileSync(filePath, content, 'utf8');
console.log("Replacements done for WS1.");
