import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Search, User as UserIcon } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";
import { Command, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from "../ui/command";
import { getCurrentUser } from "../../utils/auth";
import { TRAINING_ITEMS, OVERVIEW_ITEMS, DEPARTMENT_ITEMS, HR_MANAGEMENT_GROUPS, MY_HR_ITEMS, visibleItems, isDirectorUser } from "../../config/navigationConfig";
import { hrmsApi, HrmsEmployee } from "../../services/hrmsApi";

export default function GlobalSearch() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [employeeResults, setEmployeeResults] = useState<HrmsEmployee[]>([]);
  const navigate = useNavigate();
  const user = getCurrentUser();
  const sections = [
    { section: "Overview", items: visibleItems(OVERVIEW_ITEMS, user) },
    { section: "My Department", items: visibleItems(DEPARTMENT_ITEMS, user) },
    { section: "HR Management", items: visibleItems(HR_MANAGEMENT_GROUPS.flatMap(g => g.items), user) },
    { section: "Training", items: visibleItems(TRAINING_ITEMS, user) },
    { section: "My HR", items: isDirectorUser(user) ? [] : visibleItems(MY_HR_ITEMS, user) },
  ].filter((g) => g.items.length > 0);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!open || query.trim().length < 2) {
      setEmployeeResults([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await hrmsApi.listEmployees({ search: query.trim(), limit: 5 });
        setEmployeeResults(res.data ?? []);
      } catch {
        setEmployeeResults([]);
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [query, open]);

  function onOpenChange(v: boolean) {
    setOpen(v);
    if (!v) setQuery("");
  }

  function go(path: string) {
    onOpenChange(false);
    navigate(path);
  }

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger asChild>
        <button
          className="glow-field relative isolate flex items-center gap-2 w-full max-w-[26rem] h-9 px-3 rounded-field border border-border bg-input-background text-caption text-muted-foreground hover:border-primary/50 focus:border-primary/50 transition-colors"
        >
          <Search className="w-3.5 h-3.5 relative" />
          <span className="relative flex-1 text-left">Search features, employees...</span>
          <kbd className="relative hidden sm:inline text-overline normal-case font-medium border border-border rounded px-1 py-px">Ctrl K</kbd>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="center"
        sideOffset={8}
        className="w-[min(92vw,34rem)] p-0 shadow-overlay"
      >
        <Command>
          <CommandInput autoFocus placeholder="Search features, employees..." value={query} onValueChange={setQuery} />
          <CommandList className="max-h-[min(60vh,26rem)]">
            <CommandEmpty>No results found.</CommandEmpty>
            {employeeResults.length > 0 && (
              <CommandGroup heading="Employees">
                {employeeResults.map((emp) => (
                  <CommandItem key={emp.EMPNO} value={`emp ${emp.name} ${emp.EMPNO}`} onSelect={() => {
                    const sp = new URLSearchParams(window.location.search);
                    sp.set("empProfile", emp.EMPNO);
                    go(`?${sp.toString()}`);
                  }}>
                    <UserIcon className="w-3.5 h-3.5" />
                    <span>{emp.name}</span>
                    <span className="ml-auto text-caption text-muted-foreground font-mono">{emp.EMPNO}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
            {sections.map(({ section, items }) => (
              <CommandGroup key={section} heading={section}>
                {items.map((item) => (
                  <CommandItem key={item.id} value={`${section} ${item.label}`} onSelect={() => go(item.path)}>
                    <item.icon className="w-3.5 h-3.5" />
                    <span>{item.label}</span>
                  </CommandItem>
                ))}
              </CommandGroup>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
