/**
 * auth.ts - Sign-in / sign-out and team allow-list check.
 *
 * Accounts are created by the administrator in the Firebase console (Authentication > Users);
 * there is deliberately no self sign-up. Having an account is not enough to see data: the user
 * must also have a document allowed_users/{email in lowercase} with a `role` field
 * ("full_access" or "dashboard_only"). firestore.rules enforces the same check server-side.
 */
import {
  onAuthStateChanged,
  sendPasswordResetEmail,
  setPersistence,
  browserLocalPersistence,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User
} from "firebase/auth";
import { doc, getDocFromServer, onSnapshot } from "firebase/firestore";
import { getFirebaseAuth, getFirestoreDb } from "./app.ts";
import { isUserRole, type UserRole } from "../state/permissions.ts";

export const ALLOWED_USERS_COLLECTION = "allowed_users";

export function watchAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(getFirebaseAuth(), callback);
}

export async function signIn(email: string, password: string): Promise<void> {
  const auth = getFirebaseAuth();
  // Stay signed in across browser restarts on this device (until "Se déconnecter").
  await setPersistence(auth, browserLocalPersistence);
  await signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(getFirebaseAuth());
}

export async function requestPasswordReset(email: string): Promise<void> {
  await sendPasswordResetEmail(getFirebaseAuth(), email.trim());
}

/** Returns the user's role, or null if their email isn't on the team allow-list. */
export async function fetchTeamRole(user: User): Promise<UserRole | null> {
  if (!user.email) return null;
  try {
    const snap = await getDocFromServer(doc(getFirestoreDb(), ALLOWED_USERS_COLLECTION, user.email.toLowerCase()));
    const role = snap.exists() ? snap.data().role : null;
    return isUserRole(role) ? role : null;
  } catch (e: any) {
    // The rules refuse reading another email's document, and a missing one reads as "not
    // found" — but an unexpected rules setup can also answer permission-denied: same meaning.
    if (e?.code === "permission-denied") return null;
    throw e;
  }
}

/** French message for the Firebase Auth error codes a user can actually run into. */
export function describeAuthError(e: any): string {
  switch (e?.code) {
    case "auth/invalid-email":
      return "L'adresse courriel n'est pas valide.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Courriel ou mot de passe incorrect.";
    case "auth/user-disabled":
      return "Ce compte a été désactivé. Contactez l'administratrice.";
    case "auth/too-many-requests":
      return "Trop de tentatives. Réessayez dans quelques minutes.";
    case "auth/network-request-failed":
      return "Impossible de joindre le serveur. Vérifiez votre connexion Internet.";
    case "auth/missing-email":
      return "Entrez d'abord votre adresse courriel.";
    default:
      return "La connexion a échoué. Réessayez.";
  }
}

/** Revocation and role changes apply to open sessions, not only the next login. */
export function watchTeamRole(user: User, onRole: (role: UserRole | null) => void, onError: (error: unknown) => void): () => void {
  return onSnapshot(doc(getFirestoreDb(), ALLOWED_USERS_COLLECTION, user.email!.toLowerCase()), snapshot => {
    const role = snapshot.exists() ? snapshot.data().role : null;
    onRole(isUserRole(role) ? role : null);
  }, onError);
}
