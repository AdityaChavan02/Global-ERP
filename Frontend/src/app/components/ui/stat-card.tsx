import { Card, CardContent, CardHeader, CardTitle } from "./card";
import { cn } from "./utils";

/**
 * The product's metric tile: a small label, a large number, an optional hint
 * line. One look for the My HR Dashboard, My Attendance, the Recruitment
 * Tracker, and anywhere else a row of headline numbers is shown.
 */
export function StatCard({
  label,
  value,
  hint,
  tone,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  /** Colours the number. Omit for the neutral foreground. */
  tone?: "good" | "crit" | "warn" | "primary";
  className?: string;
}) {
  const color =
    tone === "crit" ? "text-crit"
    : tone === "good" ? "text-good"
    : tone === "warn" ? "text-warn"
    : tone === "primary" ? "text-primary"
    : "text-foreground";
  return (
    <Card data-slot="stat-card" className={className}>
      <CardHeader className="pb-2">
        <CardTitle className="text-body font-medium text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent>
        <div
          className={cn("font-bold tabular leading-none tracking-tight", color)}
          style={{ fontSize: "clamp(1.9rem, 1.5rem + 1.7vw, 2.9rem)" }}
        >
          {value}
        </div>
        {hint && <p data-slot="stat-hint" className="mt-1.5 text-caption text-muted-foreground">{hint}</p>}
      </CardContent>
    </Card>
  );
}
