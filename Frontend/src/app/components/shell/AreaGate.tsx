import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import { canEditArea, getCurrentUser, hasArea, refreshAccess } from "../../utils/auth";
import { areaForPath } from "../../utils/routeAreas";
import { ViewOnlyProvider } from "../ui/view-only";
import Loader from "../ui/loader";


/**
 * Stops a person landing on an HR page they hold no module for (for example by typing the address). The server refuses
 * every call anyway; this shows a plain message instead of an empty page full of errors.
 */
export default function AreaGate({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const area = areaForPath(pathname);
  // Grants come from the server when the shell opens. Wait for that once if this session has none stored yet.
  const [fresh, setFresh] = useState(() => getCurrentUser()?.areas !== undefined);
  useEffect(() => {
    let alive = true;
    refreshAccess().finally(() => { if (alive) setFresh(true); });
    return () => { alive = false; };
  }, []);

  if (!area) return <>{children}</>;
  if (!fresh) {
    return <Loader className="h-full" />;

  }
  const user = getCurrentUser();
  if (hasArea(user, area)) {
    // Policy Configuration is changed by one person only; others with the Policies module read it.
    const viewOnly = !canEditArea(user, area) || (pathname.startsWith("/hrms/policy") && !(user as { rulesOwner?: boolean } | null)?.rulesOwner);
    return (
      <ViewOnlyProvider value={viewOnly}>
        {children}
      </ViewOnlyProvider>
    );
  }
  return (
    <div className="px-6 py-16 max-w-xl mx-auto text-center space-y-3">
      <h1 className="text-page-title text-primary">You do not have access to this page</h1>
      <p className="text-body text-muted-foreground">
        This part of HR has not been given to you. If you need it, ask the person who manages access.
      </p>
      <Link to="/hrms/my-dashboard" className="inline-block text-label text-primary hover:underline">Go to My HR</Link>
    </div>
  );
}
