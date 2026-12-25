import { useNavigate } from "react-router";
import { useState } from "react";
import { Settings, LogOut, Camera, User, IdCard } from "lucide-react";
import PhotoDialog from "./PhotoDialog";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "../ui/dropdown-menu";
import { myHrSections, isDirectorUser } from "../../config/navigationConfig";
import { getCurrentUser, getUserInitials, logout } from "../../utils/auth";
import type { ReactNode } from "react";

export default function UserMenu({ trigger }: { trigger?: ReactNode } = {}) {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const [photoOpen, setPhotoOpen] = useState(false);
  const mine = isDirectorUser(user) ? [] : myHrSections(user).flatMap((g) => g.items);
  const myHrPath = (mine.find((i) => i.id === "my-dashboard") ?? mine[0])?.path;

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
          <div className="text-caption text-muted-foreground font-normal mt-0.5">{user?.loginId ?? user?.email}</div>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {myHrPath && (
          <DropdownMenuItem onClick={() => navigate(myHrPath)}>
            <User className="w-3.5 h-3.5" />
            My HR
          </DropdownMenuItem>
        )}
        {user?.employee_id && (
          <DropdownMenuItem onClick={() => navigate({ search: `?empProfile=${encodeURIComponent(user.employee_id!)}` })}>
            <IdCard className="w-3.5 h-3.5" />
            My profile
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={() => setPhotoOpen(true)}>
          <Camera className="w-3.5 h-3.5" />
          Change photo
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => navigate("/settings")}>
          <Settings className="w-3.5 h-3.5" />
          Preferences
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => logout(navigate)} variant="destructive">
          <LogOut className="w-3.5 h-3.5" />
          Logout
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
    <PhotoDialog open={photoOpen} onClose={() => setPhotoOpen(false)} />
    </>
  );
}
