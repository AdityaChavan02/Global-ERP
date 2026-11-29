import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import { getCurrentUser, refreshAccess } from "../../utils/auth";
import { landingPath } from "../../config/landing";
import Loader from "../ui/loader";

/** /dashboard was the old Home page. It now opens the person's own first screen. */
export default function LandingRedirect() {
  // Right after sign-in the stored user does not yet say what they may open, so ask before choosing the screen.
  const [known, setKnown] = useState(() => getCurrentUser()?.areas !== undefined);
  useEffect(() => {
    let alive = true;
    if (!known) void refreshAccess().finally(() => { if (alive) setKnown(true); });
    return () => { alive = false; };
  }, [known]);
  if (!known) return <Loader />;
  return <Navigate to={landingPath(getCurrentUser(), window.innerWidth < 768)} replace />;
}
