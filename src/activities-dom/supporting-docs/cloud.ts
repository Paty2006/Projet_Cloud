/**
 * activities-dom/supporting-docs/cloud.ts - Pièces justificatives stored online in Supabase Storage
 * (shared version of the app). In local mode the original behaviour is kept: a folder on this
 * computer linked through the File System Access API (actions.ts).
 *
 * Layout in the private bucket: "<activity id>/<file name>". Who may read or write is decided
 * server-side by the policies in supabase-storage.sql (team members only, writes for full_access).
 */
import { getSupabaseClient } from "../../supabase/client.ts";
import { SUPPORTING_DOCS_BUCKET, MAX_SUPPORTING_DOC_BYTES, SIGNED_URL_TTL, isSupabaseConfigured } from "../../supabase/config.ts";
import { isCloudMode } from "../../state/cloud-store.ts";

export interface CloudDoc {
  name: string;
  path: string;
  size: number;
  lastModified: number;
  contentType: string;
}

export interface UploadResult {
  written: string[];
  failed: { name: string; reason: string }[];
}

/** Online storage is used whenever the app runs in its shared (Firebase) version. */
export function isCloudDocsEnabled(): boolean {
  return isCloudMode() && isSupabaseConfigured();
}

/**
 * Supabase object keys only accept a limited set of characters: accents are removed and anything
 * else unusual becomes "_" ("Facture été #3.pdf" -> "Facture ete _3.pdf"). The extension is kept.
 */
export function sanitizeFileName(name: string): string {
  const cleaned = String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._\-() ]+/g, "_")
    .replace(/\s+/g, " ")
    .replace(/^[.\s]+/, "")
    .trim();
  return (cleaned || "fichier").slice(0, 180);
}

export function activityFolder(activityId: string): string {
  return sanitizeFileName(activityId).replace(/\s/g, "_");
}

export function docPath(activityId: string, fileName: string): string {
  return `${activityFolder(activityId)}/${sanitizeFileName(fileName)}`;
}

function bucket() {
  return getSupabaseClient().storage.from(SUPPORTING_DOCS_BUCKET);
}

export async function listCloudDocs(activityId: string): Promise<CloudDoc[]> {
  const folder = activityFolder(activityId);
  const { data, error } = await bucket().list(folder, { limit: 1000, sortBy: { column: "name", order: "asc" } });
  if (error) throw new Error(error.message);
  return (data || [])
    .filter(item => item.id && item.name !== ".emptyFolderPlaceholder")
    .map(item => ({
      name: item.name,
      path: `${folder}/${item.name}`,
      size: Number(item.metadata?.size) || 0,
      lastModified: new Date(item.updated_at || item.created_at || Date.now()).getTime(),
      contentType: String(item.metadata?.mimetype || "")
    }));
}

export async function uploadCloudDocs(activityId: string, files: File[]): Promise<UploadResult> {
  const result: UploadResult = { written: [], failed: [] };
  for (const file of files) {
    if (file.size > MAX_SUPPORTING_DOC_BYTES) {
      result.failed.push({ name: file.name, reason: "dépasse 25 Mo" });
      continue;
    }
    const { error } = await bucket().upload(docPath(activityId, file.name), file, {
      upsert: true,
      contentType: file.type || "application/octet-stream"
    });
    if (error) result.failed.push({ name: file.name, reason: error.message });
    else result.written.push(file.name);
  }
  return result;
}

/** Downloads a stored document as a File, so the existing preview modal can display it. */
export async function downloadCloudDoc(doc: CloudDoc): Promise<File> {
  const { data, error } = await bucket().download(doc.path);
  if (error || !data) throw new Error(error?.message || "fichier introuvable");
  return new File([data], doc.name, { type: data.type || doc.contentType, lastModified: doc.lastModified });
}

export async function deleteCloudDoc(doc: CloudDoc): Promise<void> {
  const { error } = await bucket().remove([doc.path]);
  if (error) throw new Error(error.message);
}

/** Temporary links for image thumbnails (the bucket is private), keyed by path. */
export async function signedUrlsFor(docs: CloudDoc[]): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (docs.length === 0) return urls;
  const { data, error } = await bucket().createSignedUrls(
    docs.map(d => d.path),
    SIGNED_URL_TTL
  );
  if (error || !data) return urls;
  data.forEach(entry => {
    if (entry.path && entry.signedUrl) urls.set(entry.path, entry.signedUrl);
  });
  return urls;
}
