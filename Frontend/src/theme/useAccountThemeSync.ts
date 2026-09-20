import { useEffect } from "react";

import { getCurrentUser } from "../app/utils/auth";
import { getPersonalization } from "../app/services/userApi";
import { applyTheme, getSavedThemeId, persistThemeId, themeById } from "./themes";

/**
 * Once per shell mount: pull the account's saved `ui_theme` and adopt it if
 * it differs from what this device has locally, so a theme chosen on one
 * device follows the account to the next. Silent + best-effort - the local
 * (localStorage) theme, already applied before paint, stands if this fails.
 */
export function useAccountThemeSync(): void {
  useEffect(() => {
    const uid = getCurrentUser()?.id;
    if (!uid) return;
    let cancelled = false;
    getPersonalization(uid)
      .then((p) => {
        if (cancelled) return;
        const remote = p?.ui_theme;
        if (!remote || remote === getSavedThemeId()) return;
        const theme = themeById(remote);
        if (theme.id !== remote) return; // unknown id - ignore
        applyTheme(theme);
        persistThemeId(remote);
      })
      .catch(() => {
        /* keep the local theme */
      });
    return () => {
      cancelled = true;
    };
  }, []);
}
