import React, { useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { watchAuthState, fetchTeamRole, watchTeamRole, signOut } from "../../firebase/auth.ts";
import type { UserRole } from "../../state/permissions.ts";
import { logError } from "../../utils/logger.ts";
import { LoginScreen } from "./LoginScreen.tsx";

type Phase =
  | { kind: "checking" }
  | { kind: "signed-out" }
  | { kind: "loading" }
  | { kind: "unauthorized"; email: string }
  | { kind: "error"; message: string }
  | { kind: "ready" };

interface AuthGateProps {
  /** Loads the shared data for this user (cloud mode, role, loadDatabase). Called once. */
  onAuthenticated: (user: User, role: UserRole) => Promise<void>;
  children: React.ReactNode;
}

// Module-level rather than a ref: React.StrictMode mounts effects twice in development, and the
// data must still be loaded exactly once per page load.
let dataLoad: { uid: string; promise: Promise<void> } | null = null;

/**
 * Renders the app only for a signed-in, allow-listed team member whose data has loaded;
 * otherwise the login form, a "not authorized" notice or a load error.
 */
export const AuthGate: React.FC<AuthGateProps> = ({ onAuthenticated, children }) => {
  const [phase, setPhase] = useState<Phase>({ kind: "checking" });
  const readyRef = useRef<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const handleSignOut = async () => {
    if (signingOut) return;
    setSigningOut(true);
    setSignOutError("");
    try {
      await signOut();
    } catch {
      setSignOutError("La déconnexion a échoué. Réessayez.");
    } finally {
      setSigningOut(false);
    }
  };

  useEffect(() => {
    let active = true;
    let generation = 0;
    let stopRole: (() => void) | undefined;
    const stopAuth = watchAuthState(async user => {
      const ticket = ++generation;
      stopRole?.();
      const current = () => active && generation === ticket;
      if (!user) {
        setPhase({ kind: "signed-out" });
        if (readyRef.current || dataLoad) window.location.reload();
        return;
      }
      if ((readyRef.current && readyRef.current !== user.uid) || (dataLoad && dataLoad.uid !== user.uid)) {
        setPhase({ kind: "checking" });
        window.location.reload();
        return;
      }
      setPhase({ kind: "loading" });
      try {
        const role = await fetchTeamRole(user);
        if (!current()) return;
        if (!role) {
          setPhase({ kind: "unauthorized", email: user.email || "" });
          return;
        }
        stopRole = watchTeamRole(user, nextRole => {
          if (!current() || nextRole === role) return;
          generation++;
          setPhase(nextRole ? { kind: "checking" } : { kind: "unauthorized", email: user.email || "" });
          // A reload discards both the previous role and the memory-only Firestore cache.
          window.location.reload();
        }, () => {
          if (!current()) return;
          generation++;
          setPhase({ kind: "error", message: "La vérification de vos droits a été interrompue. Rechargez la page." });
        });
        if (!dataLoad || dataLoad.uid !== user.uid) {
          dataLoad = { uid: user.uid, promise: onAuthenticated(user, role) };
        }
        await dataLoad.promise;
        if (!current()) return;
        readyRef.current = user.uid;
        setPhase({ kind: "ready" });
      } catch (e: any) {
        if (!current()) return;
        dataLoad = null;
        logError("auth", "chargement des données après connexion", e);
        setPhase({ kind: "error", message: e?.code === "permission-denied"
          ? "Votre compte n'a pas accès aux données. Contactez l'administratrice."
          : "Impossible de charger les données partagées. Vérifiez votre connexion Internet, puis réessayez." });
      }
    });
    return () => { active = false; generation++; stopAuth(); stopRole?.(); };
  }, [onAuthenticated]);

  if (phase.kind === "ready") return <>{children}</>;
  if (phase.kind === "signed-out") return <LoginScreen />;

  return (
    <div className="auth-screen">
      <div className="auth-card" role="status" aria-live="polite">
        {(phase.kind === "checking" || phase.kind === "loading") && (
          <>
            <div className="auth-spinner" aria-hidden="true" />
            <p className="auth-subtitle">
              {phase.kind === "checking" ? "Vérification de la session…" : "Chargement des données partagées…"}
            </p>
          </>
        )}

        {phase.kind === "unauthorized" && (
          <>
            <h1 className="auth-title">Accès non autorisé</h1>
            <p className="auth-subtitle">
              Le compte <strong>{phase.email}</strong> n'est pas encore autorisé à utiliser l'application. Demandez à l'administratrice de
              l'ajouter à l'équipe.
            </p>
            <button type="button" className="btn btn-secondary auth-submit" disabled={signingOut} aria-busy={signingOut} onClick={() => void handleSignOut()}>
              {signingOut ? "Déconnexion…" : "Se déconnecter"}
            </button>
          </>
        )}

        {phase.kind === "error" && (
          <>
            <h1 className="auth-title">Erreur de chargement</h1>
            <p className="auth-message auth-message-error">{phase.message}</p>
            <button type="button" className="btn btn-primary auth-submit" onClick={() => window.location.reload()}>
              Réessayer
            </button>
            <button type="button" className="auth-link" disabled={signingOut} aria-busy={signingOut} onClick={() => void handleSignOut()}>
              {signingOut ? "Déconnexion…" : "Se déconnecter"}
            </button>
          </>
        )}
        {signOutError && <p role="alert" className="auth-message auth-message-error">{signOutError}</p>}
      </div>
    </div>
  );
};
