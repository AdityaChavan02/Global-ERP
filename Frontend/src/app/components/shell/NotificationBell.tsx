import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "../ui/popover";
import { Badge } from "../ui/badge";
import { hrmsApi, HrmsNotification } from "../../services/hrmsApi";

export default function NotificationBell() {
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState<HrmsNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const loadUnreadCount = async () => {
    try {
      const res = await hrmsApi.unreadCount();
      setUnreadCount(res.count ?? 0);
    } catch {
      // A failed notification poll should never break the shell it's mounted in.
    }
  };

  useEffect(() => {
    loadUnreadCount();
    const interval = setInterval(loadUnreadCount, 60_000);
    return () => clearInterval(interval);
  }, []);

  const handleOpenChange = async (next: boolean) => {
    setOpen(next);
    if (next) {
      setLoading(true);
      try {
        const res = await hrmsApi.listNotifications();
        setNotifications(res.data ?? []);
      } catch {
        setNotifications([]);
      } finally {
        setLoading(false);
      }
    }
  };

  const markRead = async (id: string) => {
    await hrmsApi.markNotificationRead(id);
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n)));
    loadUnreadCount();
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <button className="relative w-10 h-10 flex items-center justify-center rounded-full hover:bg-secondary transition-colors text-foreground" aria-label="Notifications">
          <Bell size={20} />
          {unreadCount > 0 && (
            <Badge className="absolute top-1 right-1 h-4 min-w-4 px-1 flex items-center justify-center text-caption bg-red-500 text-primary-foreground border-0">
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 p-0">
        <div className="px-4 py-3 border-b border-border font-medium text-sm text-foreground">Notifications</div>
        <div className="max-h-96 overflow-y-auto">
          {loading && <div className="px-4 py-6 text-sm text-muted-foreground text-center">Loading…</div>}
          {!loading && notifications.length === 0 && (
            <div className="px-4 py-6 text-sm text-muted-foreground text-center">You're all caught up.</div>
          )}
          {!loading &&
            notifications.map((n) => (
              <button
                key={n.id}
                onClick={() => !n.readAt && markRead(n.id)}
                className={`w-full text-left px-4 py-3 border-b border-border hover:bg-muted transition-colors ${
                  n.readAt ? "opacity-60" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{n.title}</span>
                  {!n.readAt && <span className="mt-1 h-2 w-2 rounded-full bg-primary shrink-0" />}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">{n.body}</p>
              </button>
            ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
