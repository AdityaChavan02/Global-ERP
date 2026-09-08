import { useState } from "react";
import { Monitor, Moon, Sun, Bell, User as UserIcon, Palette, Check } from "lucide-react";
import { Dialog, DialogContent } from "../ui/dialog";
import { useTheme } from "../../../theme/use-theme";
import { getCurrentUser } from "../../utils/auth";
import { departmentLabel } from "../../config/departments";

/**
 * The account Settings modal - a centered, two-column popup: a menu rail on
 * the left, the selected section on the right, sharing one middle border.
 * Opened from the app-shell user menu ("Settings"). Deliberately tight on
 * the outer chrome; each section owns its own spacing.
 */

type SectionId = "appearance" | "notifications" | "profile";

const SECTIONS: { id: SectionId; label: string; Icon: typeof Palette }[] = [
  { id: "appearance", label: "Appearance", Icon: Palette },
  { id: "notifications", label: "Notifications", Icon: Bell },
  { id: "profile", label: "Profile", Icon: UserIcon },
];

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3.5 border-b border-border last:border-0">
      <div className="min-w-0">
        <div className="text-label text-foreground">{title}</div>
        {hint && <div className="text-caption text-muted-foreground mt-0.5">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const opts = [
    { v: "light" as const, label: "Light", Icon: Sun },
    { v: "dark" as const, label: "Dark", Icon: Moon },
    { v: "system" as const, label: "System", Icon: Monitor },
  ];
  return (
    <Row title="Theme" hint="Light, dark, or follow your operating system.">
      <div className="flex gap-1.5">
        {opts.map(({ v, label, Icon }) => (
          <button
            key={v}
            onClick={() => setTheme(v)}
            className={`flex items-center gap-1.5 px-2.5 h-8 rounded-field border text-caption transition-colors ${
              theme === v ? "border-primary bg-primary/10 text-primary font-semibold" : "border-border text-foreground hover:bg-muted"
            }`}
          >
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>
    </Row>
  );
}

function NotificationsSection() {
  const [perm, setPerm] = useState<NotificationPermission | "unsupported">(
    typeof Notification === "undefined" ? "unsupported" : Notification.permission,
  );
  const ask = async () => {
    try {
      const p = await Notification.requestPermission();
      setPerm(p);
    } catch { /* ignore */ }
  };
  return (
    <>
      <Row
        title="Desktop alerts"
        hint="Get a browser notification for new mentions, approvals and reminders while Global-ERP is open."
      >
        {perm === "granted" ? (
          <span className="inline-flex items-center gap-1.5 text-caption text-good"><Check className="w-3.5 h-3.5" /> Enabled</span>
        ) : perm === "denied" ? (
          <span className="text-caption text-muted-foreground">Blocked in browser settings</span>
        ) : perm === "unsupported" ? (
          <span className="text-caption text-muted-foreground">Not supported</span>
        ) : (
          <button onClick={ask} className="px-2.5 h-8 rounded-field border border-primary bg-primary/10 text-primary text-caption font-semibold hover:bg-primary/15 transition-colors">
            Enable
          </button>
        )}
      </Row>
      <Row title="In-app notifications" hint="The bell in the top bar always shows every notification, grouped by type.">
        <span className="text-caption text-muted-foreground">Always on</span>
      </Row>
    </>
  );
}

function ProfileSection() {
  const user = getCurrentUser();
  const fields = [
    { label: "Name", value: user?.name ?? "-" },
    { label: "Email", value: user?.email ?? "-" },
    { label: "Employee no.", value: user?.employee_id ?? "-" },
    { label: "Department", value: user?.department_id ? departmentLabel(user.department_id) : "-" },
    { label: "Role", value: user?.role ?? "-" },
  ];
  return (
    <>
      {fields.map((f) => (
        <Row key={f.label} title={f.label}>
          <span className="text-caption text-foreground tabular">{f.value}</span>
        </Row>
      ))}
      <p className="text-caption text-muted-foreground pt-3">
        Profile details and your password are managed by HR. Contact HR to change them.
      </p>
    </>
  );
}

export default function SettingsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [section, setSection] = useState<SectionId>("appearance");
  const active = SECTIONS.find((s) => s.id === section)!;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent centered className="max-w-3xl w-[92vw] p-[5px] gap-0">
        <div className="flex rounded-md overflow-hidden border border-border min-h-[460px] max-h-[80vh]">
          <div className="w-[184px] shrink-0 bg-muted/40 border-r border-border p-2 flex flex-col gap-0.5">
            <div className="px-2.5 py-2 text-overline text-muted-foreground">Settings</div>
            {SECTIONS.map(({ id, label, Icon }) => (
              <button
                key={id}
                onClick={() => setSection(id)}
                className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-label text-left transition-colors ${
                  section === id ? "bg-sidebar-primary/10 text-sidebar-primary font-semibold" : "text-foreground/85 hover:bg-muted"
                }`}
              >
                <Icon className={`w-4 h-4 ${section === id ? "text-sidebar-primary" : "text-muted-foreground"}`} />
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 min-w-0 flex flex-col">
            <div className="px-5 py-3.5 border-b border-border">
              <div className="text-section text-foreground flex items-center gap-2">
                <active.Icon className="w-4 h-4 text-primary" /> {active.label}
              </div>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-2">
              {section === "appearance" && <AppearanceSection />}
              {section === "notifications" && <NotificationsSection />}
              {section === "profile" && <ProfileSection />}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
