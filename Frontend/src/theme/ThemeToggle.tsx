import { Sun, Moon, Monitor } from "lucide-react";
import { useTheme } from "./use-theme";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";

export default function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button className="relative w-10 h-10 flex items-center justify-center rounded-full bg-background border border-border shadow-sm hover:bg-secondary transition-all outline-none focus:ring-2 focus:ring-primary/20">
          <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 text-foreground" />
          <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100 text-foreground" />
          <span className="sr-only">Toggle theme</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" className="z-[1000] min-w-[8rem] overflow-hidden rounded-xl border border-border bg-popover p-1 shadow-md text-popover-foreground">
          {[
            { name: "light", label: "Light", icon: Sun },
            { name: "dark", label: "Dark", icon: Moon },
          ].map((item) => {
            const Icon = item.icon;
            const isActive = theme === item.name;
            return (
              <DropdownMenu.Item
                key={item.name}
                onClick={() => setTheme(item.name as any)}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none transition-colors ${
                  isActive ? "bg-accent text-accent-foreground font-semibold" : "hover:bg-secondary"
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? "text-primary" : "text-muted-foreground"}`} />
                <span>{item.label}</span>
              </DropdownMenu.Item>
            );
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
