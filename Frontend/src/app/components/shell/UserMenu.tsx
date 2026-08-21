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

export default function UserMenu() {
  const navigate = useNavigate();
  const user = getCurrentUser();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-semibold text-primary-foreground bg-primary hover:opacity-90 transition-opacity"
          aria-label="Account menu"
        >
          {getUserInitials(user?.name)}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <div className="text-sm font-medium text-foreground">{user?.name ?? "Account"}</div>
          <div className="text-xs text-muted-foreground font-normal mt-0.5">{user?.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate("/chat")}>
          <Settings size={14} />
          Preferences
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => logout(navigate)} variant="destructive">
          <LogOut size={14} />
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
