/**
 * config.ts - Supabase configuration: second part of the hosting, used to store the activities'
 * pièces justificatives (invoices, receipts, contracts...) online so the whole team can open them,
 * phones included. Firebase keeps the app, the accounts and the data (see src/firebase/).
 *
 * Supabase > Project Settings > API: "Project URL" and the "publishable" key. Like the Firebase web
 * config these are NOT secrets: access is decided by the storage policies in supabase-storage.sql,
 * which only accept a signed-in Firebase user of this project who is listed in team_members.
 */
export const supabaseConfig = {
  url: "https://lgauamfrgtsqekpyyizf.supabase.co",
  publishableKey: "sb_publishable_kwoO3iB-dVM8MMYYIJ5-xQ_eu2Apbx_"
};

/** Private bucket created by supabase-storage.sql. One folder per activity: "<activity id>/<file>". */
export const SUPPORTING_DOCS_BUCKET = "pieces-justificatives";

/** Must stay in sync with file_size_limit in supabase-storage.sql (25 Mo). */
export const MAX_SUPPORTING_DOC_BYTES = 25 * 1024 * 1024;

/** How long a thumbnail/preview link stays valid, in seconds. */
export const SIGNED_URL_TTL = 3600;

export function isSupabaseConfigured(): boolean {
  return supabaseConfig.url.trim() !== "" && supabaseConfig.publishableKey.trim() !== "";
}
