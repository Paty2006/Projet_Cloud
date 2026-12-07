/**
 * client.ts - Supabase client authenticated with the Firebase session (Supabase "Third-Party Auth"
 * with Firebase): there is no second login, every request carries the current Firebase ID token.
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { supabaseConfig, isSupabaseConfigured } from "./config.ts";
import { getFirebaseAuth } from "../firebase/app.ts";
import { isFirebaseConfigured } from "../firebase/config.ts";

let client: SupabaseClient | null = null;

async function currentFirebaseToken(): Promise<string | null> {
  if (!isFirebaseConfigured()) return null;
  const user = getFirebaseAuth().currentUser;
  // getIdToken() returns the cached token and refreshes it by itself once it has expired.
  return user ? user.getIdToken() : null;
}

export function getSupabaseClient(): SupabaseClient {
  if (!isSupabaseConfigured()) throw new Error("Supabase n'est pas configuré (src/supabase/config.ts).");
  if (!client) {
    client = createClient(supabaseConfig.url, supabaseConfig.publishableKey, { accessToken: currentFirebaseToken });
  }
  return client;
}
