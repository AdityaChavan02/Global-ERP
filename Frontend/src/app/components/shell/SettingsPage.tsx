import { useState } from "react";
import { useSearchParams } from "react-router";
import { Monitor, Moon, Sun, Bell, User as UserIcon, Palette, Check } from "lucide-react";
import { useTheme } from "../../../theme/use-theme";
import { ThemeGallery } from "../../../theme/ThemeGallery";
import { getCurrentUser } from "../../utils/auth";
import { departmentLabel } from "../../config/departments";
import { Button } from "../ui/button";
import { notify } from "../ui/notify";
import { request } from "../../services/apiClient";

/**
 * Account settings, rendered as a full page in the main area (route
 * /settings) - a menu column on the left, the selected section on the
 * right, with room to breathe. Reached from the app-shell user menu.
 *
 * Global-ERP has no back end for most of the settings a workspace tool
 * usually carries (SSO, 2FA, API keys, integrations, workspace admin), so
 * this is deliberately the small honest set: appearance, notifications,
 * and a read-only profile. New panes are one SECTIONS entry + one branch.
 */

type SectionId = "appearance" | "notifications" | "profile";

const SECTIONS: { id: SectionId; label: string; Icon: typeof Palette; desc: string }[] = [
  { id: "appearance", label: "Appearance", Icon: Palette, desc: "Theme and how the app looks." },
  { id: "notifications", label: "Notifications", Icon: Bell, desc: "Desktop and in-app alerts." },
  { id: "profile", label: "Profile", Icon: UserIcon, desc: "Your account details." },
];

function Row({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col @md:flex-row @md:items-center @md:justify-between gap-3 py-4 border-b border-border last:border-0">
      <div className="min-w-0 max-w-xl">
        <div className="text-body font-medium text-foreground">{title}</div>
        {hint && <div className="text-caption text-muted-foreground mt-1">{hint}</div>}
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
    <>
      <Row title="Mode" hint="Light, dark, or follow your operating system.">
        <div className="flex gap-2">
          {opts.map(({ v, label, Icon }) => (
            <button
              key={v}
              onClick={() => setTheme(v)}
              className={`flex items-center gap-2 px-3.5 h-9 rounded-field border text-label transition-colors ${
                theme === v ? "border-primary bg-primary/10 text-primary font-semibold" : "border-border text-foreground hover:bg-muted"
              }`}
            >
              <Icon className="w-4 h-4" /> {label}
            </button>
          ))}
        </div>
      </Row>
      <ThemeGallery />
    </>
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
        hint="Get a browser notification for new mentions, approvals and reminders while Global-ERP is open in this browser."
      >
        {perm === "granted" ? (
          <span className="inline-flex items-center gap-1.5 text-label text-good"><Check className="w-4 h-4" /> Enabled</span>
        ) : perm === "denied" ? (
          <span className="text-caption text-muted-foreground">Blocked in browser settings</span>
        ) : perm === "unsupported" ? (
          <span className="text-caption text-muted-foreground">Not supported in this browser</span>
        ) : (
          <button onClick={ask} className="px-3.5 h-9 rounded-field border border-primary bg-primary/10 text-primary text-label font-semibold hover:bg-primary/15 transition-colors">
            Enable
          </button>
        )}
      </Row>
      <Row title="In-app notifications" hint="The bell in the top bar always shows every notification, grouped by type - mentions, approvals, reminders, tasks and system.">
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
          <span className="text-body text-foreground tabular">{f.value}</span>
        </Row>
      ))}
      <Row title="Other devices" hint="Signs your login out everywhere except here. Use it if you signed in somewhere you no longer trust.">
        <Button
          variant="outline"
          size="sm"
          onClick={() =>
            request<{ message: string }>("/sessions/end-others", { method: "POST" })
              .then((r) => notify.success(r.message))
              .catch((e) => notify.error(e instanceof Error ? e.message : "Could not do that."))
          }
        >
          Sign out other devices
        </Button>
      </Row>
      <p className="text-caption text-muted-foreground pt-4">
        Your profile details and password are managed by HR. Contact HR to change them.
      </p>
    </>
  );
}

export default function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const raw = params.get("section");
  const section: SectionId = SECTIONS.some((s) => s.id === raw) ? (raw as SectionId) : "appearance";
  const active = SECTIONS.find((s) => s.id === section)!;

  return (
    <div className="h-full flex min-h-0">
      <aside className="w-60 shrink-0 border-r border-border bg-muted/30 p-3 flex flex-col gap-0.5 overflow-y-auto">
        <div className="px-2.5 py-2 text-overline text-muted-foreground">Settings</div>
        {SECTIONS.map(({ id, label, Icon, desc }) => (
          <button
            key={id}
            onClick={() => setParams(id === "appearance" ? {} : { section: id }, { replace: true })}
            className={`flex items-start gap-2.5 rounded-md px-2.5 py-2.5 text-left transition-colors ${
              section === id ? "bg-primary/10 text-primary" : "text-foreground/85 hover:bg-muted"
            }`}
          >
            <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${section === id ? "text-primary" : "text-muted-foreground"}`} />
            <span className="min-w-0">
              <span className={`block text-label ${section === id ? "font-semibold" : ""}`}>{label}</span>
              <span className="block text-caption text-muted-foreground truncate">{desc}</span>
            </span>
          </button>
        ))}
      </aside>

      <div className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-2xl px-6 sm:px-10 py-8">
          <h1 className="text-page-title text-foreground flex items-center gap-2.5">
            <active.Icon className="w-5 h-5 text-primary" /> {active.label}
          </h1>
          <p className="text-caption text-muted-foreground mt-1">{active.desc}</p>
          <div className="mt-6">
            {section === "appearance" && <AppearanceSection />}
            {section === "notifications" && <NotificationsSection />}
            {section === "profile" && <ProfileSection />}
          </div>
        </div>
      </div>
    </div>
  );
}
