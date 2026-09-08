import { useState } from "react";
import { useNavigate } from "react-router";
import { Settings, LogOut } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import { getCurrentUser, getUserInitials, logout } from "../../utils/auth";
import SettingsDialog from "./SettingsDialog";
import type { ReactNode } from "react";

export default function UserMenu({ trigger }: { trigger?: ReactNode } = {}) {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {trigger ?? (
            <button
              className="w-9 h-9 rounded-full flex items-center justify-center text-label text-primary-foreground bg-primary hover:opacity-90 transition-opacity"
              aria-label="Account menu"
            >
              {getUserInitials(user?.name)}
            </button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          <DropdownMenuLabel>
            <div className="text-label text-foreground">{user?.name ?? "Account"}</div>
            <div className="text-caption text-muted-foreground font-normal mt-0.5">{user?.email}</div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setSettingsOpen(true)}>
            <Settings size={14} />
            Settings
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => logout(navigate)} variant="destructive">
            <LogOut size={14} />
            Logout
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
    </>
  );
}
