import test, { mock } from "node:test";
import assert from "node:assert/strict";
import { dom } from "../dom-mock.ts";
import React, { act } from "react";
import { render, cleanup } from "@testing-library/react";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
let authListener: (user: any) => unknown;
let roleListener: (role: any) => void;
let reloads = 0;
Object.defineProperty(window.location, "reload", { configurable: true, value: () => { reloads++; } });
mock.module("../../src/components/auth/LoginScreen.tsx", { namedExports: {
  LoginScreen: () => <div>Connexion</div>
} });
mock.module("../../src/firebase/auth.ts", { namedExports: {
  watchAuthState: (listener: typeof authListener) => { authListener = listener; return () => {}; },
  fetchTeamRole: async () => "full_access",
  watchTeamRole: (_user: unknown, listener: typeof roleListener) => { roleListener = listener; return () => {}; },
  signOut: async () => {}, signIn: async () => {}, requestPasswordReset: async () => {},
  describeAuthError: () => "Erreur de test"
} });
const { AuthGate } = await import("../../src/components/auth/AuthGate.tsx");

test.after(() => { cleanup(); mock.restoreAll(); dom.window.close(); });

test("account change while loading cannot reveal previous data; revocation hides a ready application", async () => {
  let finishLoad!: () => void;
  const loading = new Promise<void>(resolve => { finishLoad = resolve; });
  const alice = { uid: "alice", email: "alice@example.test" };
  const bob = { uid: "bob", email: "bob@example.test" };
  const onAuthenticated = async () => loading;
  let aliceCallback: unknown;
  const first = render(<AuthGate onAuthenticated={onAuthenticated}><div>DONNEES PRIVEES</div></AuthGate>);
  await act(async () => { aliceCallback = authListener(alice); await Promise.resolve(); });
  assert.match(first.container.textContent!, /Chargement/);
  await act(async () => { await authListener(bob); });
  assert.equal(reloads, 1);
  await act(async () => { finishLoad(); await aliceCallback; });
  assert.doesNotMatch(first.container.textContent!, /DONNEES PRIVEES/);
  cleanup();

  const second = render(<AuthGate onAuthenticated={onAuthenticated}><div>DONNEES PRIVEES</div></AuthGate>);
  await act(async () => { await authListener(alice); });
  assert.match(second.container.textContent!, /DONNEES PRIVEES/);
  await act(async () => { roleListener(null); });
  assert.match(second.container.textContent!, /Accès non autorisé/);
  assert.doesNotMatch(second.container.textContent!, /DONNEES PRIVEES/);
  assert.equal(reloads, 2);
});
