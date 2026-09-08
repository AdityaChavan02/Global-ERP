import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { ChevronDown, Users as HrIcon, UserCircle, PanelLeftClose, PanelLeftOpen, Building2 } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarGroupContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
} from "../ui/sidebar";
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from "../ui/collapsible";
import { getCurrentUser, getUserInitials } from "../../utils/auth";
import { OVERVIEW_ITEMS, DEPARTMENT_ITEMS, HR_MANAGEMENT_GROUPS, MY_HR_ITEMS, FINANCE_ITEMS, DESIGN_ITEMS, visibleItems, NavItem, NavGroup } from "../../config/navigationConfig";
import logo from "../../../imports/image-1.png";
import logoDark from "../../../imports/Image-11.png";
import { useTheme } from "../../../theme/use-theme";

function NavButton({ item, isActive, collapsed, onClick }: { item: NavItem; isActive: boolean; collapsed: boolean; onClick: () => void }) {
  const Icon = item.icon;
  return (
    <SidebarMenuButton
      data-active={isActive}
      onClick={onClick}
      title={collapsed ? item.label : undefined}
      className={`${collapsed ? "justify-center" : ""} ${
        isActive
          ? "relative before:absolute before:left-0 before:top-1 before:bottom-1 before:w-0.5 before:rounded-full before:bg-primary bg-primary/[0.12] text-primary font-semibold hover:relative before:absolute before:left-0 before:top-1 before:bottom-1 before:w-0.5 before:rounded-full before:bg-primary bg-primary/[0.12] hover:text-primary data-[active=true]:relative before:absolute before:left-0 before:top-1 before:bottom-1 before:w-0.5 before:rounded-full before:bg-primary bg-primary/[0.12] data-[active=true]:text-primary dark:shadow-[inset_0_0_12px_-6px_rgba(59,130,246,0.2)]"
          : "text-sidebar-foreground hover:bg-sidebar-accent"
      }`}
    >
      <Icon size={16} />
      {!collapsed && <span>{item.label}</span>}
    </SidebarMenuButton>
  );
}

function CollapsibleNavGroup({
  label,
  icon: GroupIcon,
  items,
  activePath,
  collapsed,
  onExpandSidebar,
  onNavigate,
}: {
  label: string;
  icon: NavItem["icon"];
  items: NavItem[];
  activePath: string;
  collapsed: boolean;
  onExpandSidebar: () => void;
  onNavigate: (path: string) => void;
}) {
  const groupActive = items.some((i) => i.path === activePath);
  const [open, setOpen] = useState(groupActive);

  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <Collapsible open={!collapsed && open} onOpenChange={setOpen}>
          <SidebarMenu>
            <SidebarMenuItem>
              <CollapsibleTrigger asChild>
                <SidebarMenuButton
                  data-active={groupActive}
                  title={collapsed ? label : undefined}
                  onClick={() => {
                    if (collapsed) {
                      onExpandSidebar();
                      setOpen(true);
                    }
                  }}
                  className={`${collapsed ? "justify-center" : ""} ${
                    groupActive
                      ? "relative before:absolute before:left-0 before:top-1 before:bottom-1 before:w-0.5 before:rounded-full before:bg-primary bg-primary/[0.12] text-primary font-medium"
                      : "text-sidebar-foreground hover:bg-sidebar-accent"
                  }`}
                >
                  <GroupIcon size={16} />
                  {!collapsed && (
                    <>
                      <span>{label}</span>
                      <ChevronDown size={14} className={`ml-auto transition-transform ${open ? "rotate-180" : ""}`} />
                    </>
                  )}
                </SidebarMenuButton>
              </CollapsibleTrigger>
            </SidebarMenuItem>
          </SidebarMenu>
          {!collapsed && (
            <CollapsibleContent>
              <SidebarMenu className="mt-1 border-l border-sidebar-border ml-4 pl-2">
                {items.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <NavButton item={item} isActive={activePath === item.path} collapsed={false} onClick={() => onNavigate(item.path)} />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </CollapsibleContent>
          )}
        </Collapsible>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

function NestedCollapsibleNavGroup({
  label,
  icon: GroupIcon,
  groups,
  activePath,
  collapsed,
  onExpandSidebar,
  onNavigate,
}: {
  label: string;
  icon: NavItem["icon"];
  groups: NavGroup[];
  activePath: string;
  collapsed: boolean;
  onExpandSidebar: () => void;
  onNavigate: (path: string) => void;
}) {
  const groupActive = groups.some((g) => g.items.some((i) => i.path === activePath));
  const [open, setOpen] = useState(groupActive);

  return (
    <SidebarGroup>
      <SidebarGroupContent>
        <Collapsible open={!collapsed && open} onOpenChange={setOpen}>
          <SidebarMenu>
            <SidebarMenuItem>
              <CollapsibleTrigger asChild>
                <SidebarMenuButton
                  data-active={groupActive}
                  title={collapsed ? label : undefined}
                  onClick={() => {
                    if (collapsed) {
                      onExpandSidebar();
                      setOpen(true);
                    }
                  }}
                  className={`${collapsed ? "justify-center" : ""} ${
                    groupActive
                      ? "relative before:absolute before:left-0 before:top-1 before:bottom-1 before:w-0.5 before:rounded-full before:bg-primary bg-primary/[0.12] text-primary font-medium"
                      : "text-sidebar-foreground hover:bg-sidebar-accent"
                  }`}
                >
                  <GroupIcon size={16} />
                  {!collapsed && (
                    <>
                      <span>{label}</span>
                      <ChevronDown size={14} className={`ml-auto transition-transform ${open ? "rotate-180" : ""}`} />
                    </>
                  )}
                </SidebarMenuButton>
              </CollapsibleTrigger>
            </SidebarMenuItem>
          </SidebarMenu>
          {!collapsed && (
            <CollapsibleContent>
              <div className="mt-1 ml-4 flex flex-col gap-2">
                {groups.map((group) => {
                  if (!group.label) {
                    return (
                      <SidebarMenu key={group.id} className="ml-0 pl-0">
                        {group.items.map((item) => (
                          <SidebarMenuItem key={item.id}>
                            <NavButton item={item} isActive={activePath === item.path} collapsed={false} onClick={() => onNavigate(item.path)} />
                          </SidebarMenuItem>
                        ))}
                      </SidebarMenu>
                    );
                  }
                  return (
                    <div key={group.id} className="flex flex-col">
                      <div className="text-caption font-semibold text-primary/60 uppercase tracking-wider px-2 py-1.5">{group.label}</div>
                      <SidebarMenu className="border-l border-sidebar-border ml-2 pl-2">
                        {group.items.map((item) => (
                          <SidebarMenuItem key={item.id}>
                            <NavButton item={item} isActive={activePath === item.path} collapsed={false} onClick={() => onNavigate(item.path)} />
                          </SidebarMenuItem>
                        ))}
                      </SidebarMenu>
                    </div>
                  );
                })}
              </div>
            </CollapsibleContent>
          )}
        </Collapsible>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

export default function LeftSidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getCurrentUser();
  const { theme } = useTheme();
  const isDark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  const [collapsed, setCollapsed] = useState(false);

  const overview = visibleItems(OVERVIEW_ITEMS, user);
  const department = visibleItems(DEPARTMENT_ITEMS, user);
  const hrManagementGroups = HR_MANAGEMENT_GROUPS.map((group) => ({
    ...group,
    items: visibleItems(group.items, user),
  })).filter((group) => group.items.length > 0);
  const myHrItems = visibleItems(MY_HR_ITEMS, user);
  const financeItems = visibleItems(FINANCE_ITEMS, user);
  const designItems = visibleItems(DESIGN_ITEMS, user);

  // Sidebar no longer collapses automatically when an item is clicked.
  function goTo(path: string) {
    navigate(path);
  }

  return (
    <Sidebar
      collapsible="none"
      className={`h-full border-r border-sidebar-border bg-sidebar shrink-0 transition-[width] duration-300 ease-in-out ${
        collapsed ? "w-16" : "w-64"
      }`}
    >
      <div className={`h-16 shrink-0 border-b border-sidebar-border flex items-center ${collapsed ? "justify-center px-2" : "justify-between px-4"}`}>
        {!collapsed && (
          <button onClick={() => navigate("/dashboard")} className="flex items-center shrink-0 min-w-0">
            <img src={isDark ? logoDark : logo} alt="Global-ERP" className="h-8 w-auto" />
          </button>
        )}
        <button
          onClick={() => setCollapsed((v) => !v)}
          className="p-1.5 rounded-field text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors shrink-0"
          title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {overview.map((item) => (
                <SidebarMenuItem key={item.id}>
                  <NavButton item={item} isActive={location.pathname === item.path} collapsed={collapsed} onClick={() => goTo(item.path)} />
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        {department.length > 0 && (
          <SidebarGroup>
            {!collapsed && <SidebarGroupLabel className="text-muted-foreground">My Department</SidebarGroupLabel>}
            <SidebarGroupContent>
              <SidebarMenu>
                {department.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <NavButton item={item} isActive={location.pathname === item.path} collapsed={collapsed} onClick={() => goTo(item.path)} />
                  </SidebarMenuItem>
                ))}
                {designItems.map((item) => (
                  <SidebarMenuItem key={item.id}>
                    <NavButton item={item} isActive={location.pathname.startsWith("/design/")} collapsed={collapsed} onClick={() => goTo(item.path)} />
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}

        {hrManagementGroups.length > 0 && (
          <NestedCollapsibleNavGroup
            label="HR Management"
            icon={HrIcon}
            groups={hrManagementGroups}
            activePath={location.pathname}
            collapsed={collapsed}
            onExpandSidebar={() => setCollapsed(false)}
            onNavigate={goTo}
          />
        )}

        {financeItems.length > 0 && (
          <CollapsibleNavGroup
            label="Finance Portal"
            icon={Building2}
            items={financeItems}
            activePath={location.pathname}
            collapsed={collapsed}
            onExpandSidebar={() => setCollapsed(false)}
            onNavigate={goTo}
          />
        )}

        <CollapsibleNavGroup
          label="My HR"
          icon={UserCircle}
          items={myHrItems}
          activePath={location.pathname}
          collapsed={collapsed}
          onExpandSidebar={() => setCollapsed(false)}
          onNavigate={goTo}
        />
      </SidebarContent>

      <div className={`mt-auto p-3 border-t border-sidebar-border flex items-center gap-2.5 ${collapsed ? "justify-center" : ""}`}>
        <div className="w-8 h-8 rounded-full flex items-center justify-center text-overline text-primary-foreground bg-primary shrink-0">
          {getUserInitials(user?.name)}
        </div>
        {!collapsed && (
          <div className="min-w-0">
            <div className="text-label text-sidebar-foreground truncate">{user?.name ?? "User"}</div>
            <div className="text-caption text-muted-foreground truncate">{user?.email}</div>
          </div>
        )}
      </div>
    </Sidebar>
  );
}
