import { Sun, Moon } from "lucide-react";
import { useTheme } from "./use-theme";

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  const isDark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);

  const handleToggle = () => {
    setTheme(isDark ? "light" : "dark");
  };

  return (
    <button
      onClick={handleToggle}
      className="relative w-10 h-10 flex items-center justify-center rounded-full bg-background border border-border shadow-sm hover:bg-secondary transition-all outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer overflow-hidden"
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
    >
      {isDark ? (
        <Moon className="h-[1.2rem] w-[1.2rem] text-foreground transition-all duration-300 transform rotate-0 scale-100" />
      ) : (
        <Sun className="h-[1.2rem] w-[1.2rem] text-foreground transition-all duration-300 transform rotate-0 scale-100" />
      )}
      <span className="sr-only">Toggle theme</span>
    </button>
  );
}
