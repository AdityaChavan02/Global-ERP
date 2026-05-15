import { useTheme } from "./ThemeProvider";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <div className="flex items-center gap-1 p-1 bg-theme-bg border border-theme-border rounded-lg shadow-sm w-fit text-theme-text transition-colors">
      {(["light", "dark", "system"] as const).map((t) => (
        <button
          key={t}
          onClick={() => setTheme(t)}
          className={`px-3 py-1.5 text-sm font-medium rounded-md capitalize transition-all ${
            theme === t
              ? "bg-theme-accent text-theme-accent-text shadow"
              : "hover:bg-theme-hover"
          }`}
          aria-label={`Set theme to ${t}`}
        >
          {t}
        </button>
      ))}
    </div>
  );
}
