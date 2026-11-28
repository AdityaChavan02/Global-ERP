import { Navigate } from "react-router";
import { getCurrentUser } from "../../utils/auth";
import { landingPath } from "../../config/landing";

/** /dashboard was the old Home page. It now opens the person's own first screen. */
export default function LandingRedirect() {
  return <Navigate to={landingPath(getCurrentUser(), window.innerWidth < 768)} replace />;
}
