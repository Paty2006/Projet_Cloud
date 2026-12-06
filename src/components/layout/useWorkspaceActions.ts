import { useState } from "react";
import { useAppState, saveDatabaseOrRollback } from "../../state/state.ts";
import { getTheme, setTheme } from "../../state/settings-repository.ts";
import { getCloudUser } from "../../state/cloud-store.ts";
import { signOut } from "../../firebase/auth.ts";
import { showToast } from "../../utils/utils.ts";

/** Shared actions for the desktop rail and mobile personal preferences. */
export function useWorkspaceActions() {
  const theme = useAppState(s => s.settings.theme || "dark");
  const [savingTheme, setSavingTheme] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const cloudUser = getCloudUser();

  const handleToggleTheme = async () => {
    if (savingTheme) return;
    setSavingTheme(true);
    const previous = getTheme();
    const next = theme === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    setTheme(next);
    try {
      await saveDatabaseOrRollback(() => {
        setTheme(previous);
        document.documentElement.setAttribute("data-theme", previous);
      }, "Le changement de thème n'a pas été enregistré. Réessayez.");
    } finally {
      setSavingTheme(false);
    }
  };

  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    try { await signOut(); }
    catch { showToast("La déconnexion a échoué. Réessayez.", "error"); }
    finally { setSigningOut(false); }
  };

  return { theme, savingTheme, signingOut, cloudUser, handleToggleTheme, handleSignOut };
}
