/**
 * permissions.ts - Role-based view access, wired in ahead of real Firebase Auth so plugging in
 * actual sign-in later is a one-function swap (getCurrentUserRole's body) instead of threading
 * permission checks through the UI under time pressure. With Firebase configured, the role comes
 * from the signed-in user's allowed_users document (setSignedInUserRole); in local-only mode
 * everyone gets "full_access". The Firestore rules enforce the same roles server-side — hiding a
 * view here is only for convenience, not the security boundary.
 */

export type UserRole = "full_access" | "dashboard_only";

// Views each role may see, by the same view ids used in Sidebar.tsx's NAV_ITEMS / App.tsx's
// currentView. A role with no entry here (like "full_access") is treated as unrestricted — every
// current and future view — rather than requiring every role to enumerate the full view list, so
// adding a new view later can't silently lock existing "full_access" users out of it.
const RESTRICTED_VIEWS: Partial<Record<UserRole, string[]>> = {
  dashboard_only: ["dashboard"]
};

// Debug-only role override for previewing a restricted role without any real login — there's no
// auth to sign in with yet. Deliberately not surfaced anywhere in the UI (no button, no menu):
// open the browser console and run
//   localStorage.setItem("outil_marie_role_override_debug", "dashboard_only")
// then reload. Clear it (or set it back to "full_access") to return to the normal view.
const ROLE_OVERRIDE_KEY = "outil_marie_role_override_debug";

// Role of the signed-in team member, read at login from their allowed_users/{email} document
// (see src/firebase/auth.ts). Null in local-only mode (no Firebase configured), where the debug
// override below and the "full_access" default still apply.
let signedInRole: UserRole | null = null;

export function isUserRole(value: unknown): value is UserRole {
  return value === "full_access" || value === "dashboard_only";
}

export function setSignedInUserRole(role: UserRole | null): void {
  signedInRole = role;
}

export function getCurrentUserRole(): UserRole {
  if (signedInRole) return signedInRole;
  try {
    const override = typeof localStorage !== "undefined" ? localStorage.getItem(ROLE_OVERRIDE_KEY) : null;
    if (override === "dashboard_only" || override === "full_access") return override;
  } catch {
    // localStorage unavailable (e.g. the Node test environment) - fall through to the default.
  }
  return "full_access";
}

export function canAccessView(viewId: string, role: UserRole = getCurrentUserRole()): boolean {
  const restrictedTo = RESTRICTED_VIEWS[role];
  return !restrictedTo || restrictedTo.includes(viewId);
}
