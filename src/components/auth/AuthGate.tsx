import React, { useEffect, useRef, useState } from "react";
import type { User } from "firebase/auth";
import { watchAuthState, fetchTeamRole, signOut } from "../../firebase/auth.ts";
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
let dataLoad: Promise<void> | null = null;

/**
 * Renders the app only for a signed-in, allow-listed team member whose data has loaded;
 * otherwise the login form, a "not authorized" notice or a load error.
 */
export const AuthGate: React.FC<AuthGateProps> = ({ onAuthenticated, children }) => {
  const [phase, setPhase] = useState<Phase>({ kind: "checking" });
  const readyRef = useRef(false);

  useEffect(() => {
    return watchAuthState(async user => {
      if (!user) {
        // Signed out after the app was running: reload so no module keeps the previous user's
        // data in memory.
        if (readyRef.current || dataLoad) {
          window.location.reload();
          return;
        }
        setPhase({ kind: "signed-out" });
        return;
      }
      if (readyRef.current) return;

      setPhase({ kind: "loading" });
      try {
        if (!dataLoad) {
          const role = await fetchTeamRole(user);
          if (!role) {
            setPhase({ kind: "unauthorized", email: user.email || "" });
            return;
          }
          dataLoad = onAuthenticated(user, role);
        }
        await dataLoad;
        readyRef.current = true;
        setPhase({ kind: "ready" });
      } catch (e: any) {
        dataLoad = null;
        logError("auth", "chargement des données après connexion", e);
        setPhase({
          kind: "error",
          message:
            e?.code === "permission-denied"
              ? "Votre compte n'a pas accès aux données. Contactez l'administratrice."
              : "Impossible de charger les données partagées. Vérifiez votre connexion Internet, puis réessayez."
        });
      }
    });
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
            <button type="button" className="btn btn-secondary auth-submit" onClick={() => void signOut()}>
              Se déconnecter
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
            <button type="button" className="auth-link" onClick={() => void signOut()}>
              Se déconnecter
            </button>
          </>
        )}
      </div>
    </div>
  );
};
