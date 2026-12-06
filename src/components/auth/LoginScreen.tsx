import React, { useState } from "react";
import { signIn, requestPasswordReset, describeAuthError } from "../../firebase/auth.ts";
import logoUrl from "../../assets/logo.png";

/** Email/password sign-in form, shown until a team member is signed in. */
export const LoginScreen: React.FC = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || resetting) return;
    setError("");
    setInfo("");
    setBusy(true);
    try {
      await signIn(email, password);
      // AuthGate takes over from here through onAuthStateChanged.
    } catch (err) {
      setError(describeAuthError(err));
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (busy || resetting) return;
    setError("");
    setInfo("");
    if (!email.trim()) {
      setError("Entrez d'abord votre adresse courriel, puis cliquez de nouveau sur « Mot de passe oublié ».");
      return;
    }
    setResetting(true);
    try {
      await requestPasswordReset(email);
      setInfo("Si un compte existe pour cette adresse, un courriel de réinitialisation vient d'être envoyé.");
    } catch (err) {
      setError(describeAuthError(err));
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="auth-screen auth-screen-branded">
      <aside className="auth-story" aria-label="Outil Marie, services communautaires">
        <div className="auth-story-brand">
          <img src={logoUrl} alt="" />
          <span>Outil Marie</span>
        </div>
        <div className="auth-story-copy">
          <h2>Services communautaires</h2>
        </div>
        <img className="auth-illustration" src="/images/community-center.jpg" alt="" />
      </aside>
      <div className="auth-form-panel">
        <form className="auth-card" onSubmit={handleSubmit}>
          <img src={logoUrl} alt="" className="auth-logo" />
          <h1 className="auth-title">Bienvenue.</h1>
          <p className="auth-subtitle">Connectez-vous avec le compte fourni par votre coordonnatrice.</p>

          <div className="form-group">
            <label htmlFor="auth-email">Courriel</label>
            <input
              id="auth-email"
              className="form-input"
              type="email"
              autoComplete="username"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
              disabled={busy || resetting}
              autoFocus
            />
          </div>

          <div className="form-group">
            <label htmlFor="auth-password">Mot de passe</label>
            <input
              id="auth-password"
              className="form-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
              disabled={busy || resetting}
            />
          </div>

          {error && (
            <p className="auth-message auth-message-error" role="alert">
              {error}
            </p>
          )}
          {info && (
            <p className="auth-message auth-message-info" role="status">
              {info}
            </p>
          )}

          <button
            type="submit"
            className="btn btn-primary auth-submit"
            disabled={busy || resetting || !email || !password}
            aria-busy={busy}
          >
            {busy && <span className="button-spinner" aria-hidden="true" />}
            {busy ? "Connexion…" : "Se connecter"}
          </button>
          <button type="button" className="auth-link" onClick={handleReset} disabled={busy || resetting} aria-busy={resetting}>
            {resetting && <span className="button-spinner" aria-hidden="true" />}
            {resetting ? "Envoi en cours…" : "Mot de passe oublié ?"}
          </button>
          <p className="auth-access-note">Accès réservé à l’équipe. Pour obtenir un compte, contactez votre coordonnatrice.</p>
        </form>
        <p className="auth-panel-footer">Gestion des services communautaires</p>
      </div>
    </div>
  );
};
