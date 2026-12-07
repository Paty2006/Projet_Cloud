/**
 * activities-dom/supporting-docs/cloud-status.ts - UI of the "Pièces justificatives" tab in the
 * shared version: files stored online (Supabase Storage, see cloud.ts) instead of a folder linked on
 * this computer. Same look as the local version (search, sort, drag-and-drop, preview, ZIP), plus an
 * "Ajouter des fichiers" button (works on phones, camera included) and deletion.
 */
import { escapeHtml, showToast } from "../../utils/utils.ts";
import { openFilePreviewModal, IMAGE_EXTENSIONS } from "../file-preview/dispatch.ts";
import { getCurrentUserRole } from "../../state/permissions.ts";
import { listCloudDocs, uploadCloudDocs, downloadCloudDoc, deleteCloudDoc, signedUrlsFor, type CloudDoc } from "./cloud.ts";

const CONTAINER_ID = "supporting-docs-status";

type SortKey = "name-asc" | "name-desc" | "date-desc" | "date-asc" | "size-desc" | "size-asc";

function formatSize(bytes: number): string {
  if (bytes < 1024) return bytes + " o";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " Ko";
  return (bytes / (1024 * 1024)).toFixed(1) + " Mo";
}

function isImage(name: string): boolean {
  const idx = name.lastIndexOf(".");
  return idx !== -1 && IMAGE_EXTENSIONS.has(name.slice(idx).toLowerCase());
}

export function filterAndSortDocs(docs: CloudDoc[], query: string, sortKey: SortKey): CloudDoc[] {
  const q = query.trim().toLowerCase();
  const list = q ? docs.filter(d => d.name.toLowerCase().includes(q)) : docs.slice();
  const [field, dir] = sortKey.split("-") as ["name" | "date" | "size", "asc" | "desc"];
  list.sort((a, b) => {
    const cmp = field === "date" ? a.lastModified - b.lastModified : field === "size" ? a.size - b.size : a.name.localeCompare(b.name, "fr");
    return dir === "desc" ? -cmp : cmp;
  });
  return list;
}

function triggerDownload(file: File) {
  const url = URL.createObjectURL(file);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function downloadAllAsZip(activityId: string, docs: CloudDoc[]) {
  try {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    for (const doc of docs) zip.file(doc.name, await downloadCloudDoc(doc));
    const blob = await zip.generateAsync({ type: "blob" });
    triggerDownload(new File([blob], `pieces-justificatives-${activityId}.zip`, { type: "application/zip" }));
  } catch (e: any) {
    showToast("Impossible de générer le fichier ZIP : " + (e?.message || e), "error");
  }
}

// The drawer may have been closed or switched to another activity while we were awaiting the
// network: only write into the container if it is still the one we started with.
function stillMounted(container: HTMLElement): boolean {
  return document.getElementById(CONTAINER_ID) === container;
}

export async function renderCloudDocsStatus(act: any): Promise<void> {
  const container = document.getElementById(CONTAINER_ID);
  if (!container || !act?.id) return;
  const canEdit = getCurrentUserRole() === "full_access";

  container.innerHTML = `<span style="color: var(--text-muted);">Chargement des pièces justificatives...</span>`;

  let docs: CloudDoc[];
  try {
    docs = await listCloudDocs(act.id);
  } catch (e: any) {
    if (!stillMounted(container)) return;
    container.innerHTML = `
      <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
        <span style="color: var(--danger-text);">Impossible de lire les pièces justificatives en ligne : ${escapeHtml(e?.message || "erreur inconnue")}</span>
        <button type="button" class="btn btn-secondary" id="cloud-docs-retry-btn" style="padding: 6px 12px; font-size: 0.85rem;">Réessayer</button>
      </div>`;
    container.querySelector("#cloud-docs-retry-btn")?.addEventListener("click", () => renderCloudDocsStatus(act));
    return;
  }
  if (!stillMounted(container)) return;

  const thumbs = await signedUrlsFor(docs.filter(d => isImage(d.name))).catch(() => new Map<string, string>());
  if (!stillMounted(container)) return;

  container.innerHTML = `
    <div class="cloud-docs-head">
      <span class="badge badge-success" title="Fichiers conservés dans Supabase Storage, visibles par toute l'équipe">En ligne · ${docs.length} fichier(s)</span>
      ${canEdit ? `<label class="btn btn-primary cloud-docs-add-btn" style="padding: 6px 12px; font-size: 0.85rem;">Ajouter des fichiers<input type="file" id="cloud-docs-input" multiple hidden /></label>` : ""}
      <button type="button" class="btn btn-secondary" id="cloud-docs-refresh-btn" style="padding: 6px 12px; font-size: 0.85rem;">Actualiser</button>
      ${docs.length > 0 ? `<button type="button" class="btn btn-secondary" id="cloud-docs-zip-btn" style="padding: 6px 12px; font-size: 0.85rem;">Télécharger tout (ZIP)</button>` : ""}
    </div>
    ${
      docs.length > 0
        ? `<div class="supporting-docs-toolbar">
      <input type="search" id="cloud-docs-search" class="supporting-docs-search" placeholder="Rechercher un fichier..." aria-label="Rechercher un fichier" />
      <select id="cloud-docs-sort" class="supporting-docs-sort" aria-label="Trier les fichiers">
        <option value="name-asc">Nom (A → Z)</option>
        <option value="name-desc">Nom (Z → A)</option>
        <option value="date-desc">Date (récent d'abord)</option>
        <option value="date-asc">Date (ancien d'abord)</option>
        <option value="size-desc">Taille (plus gros d'abord)</option>
        <option value="size-asc">Taille (plus petit d'abord)</option>
      </select>
    </div>`
        : ""
    }
    ${canEdit ? `<div id="cloud-docs-dropzone" class="supporting-docs-dropzone">Glissez-déposez des fichiers ici (25 Mo maximum par fichier)</div>` : ""}
    <div id="cloud-docs-list"></div>
  `;

  const listMount = container.querySelector("#cloud-docs-list") as HTMLElement;
  const searchInput = container.querySelector("#cloud-docs-search") as HTMLInputElement | null;
  const sortSelect = container.querySelector("#cloud-docs-sort") as HTMLSelectElement | null;

  const upload = async (files: File[]) => {
    if (files.length === 0) return;
    const dropzone = container.querySelector("#cloud-docs-dropzone");
    if (dropzone) dropzone.textContent = `Envoi de ${files.length} fichier(s) en cours...`;
    const result = await uploadCloudDocs(act.id, files);
    if (result.written.length > 0) showToast(`${result.written.length} fichier(s) ajouté(s) aux pièces justificatives.`, "success");
    if (result.failed.length > 0) showToast(`Échec de l'envoi : ${result.failed.map(f => `${f.name} (${f.reason})`).join(", ")}`, "error", 8000);
    if (stillMounted(container)) renderCloudDocsStatus(act);
  };

  const renderList = () => {
    const visible = filterAndSortDocs(docs, searchInput?.value || "", (sortSelect?.value as SortKey) || "name-asc");
    if (docs.length === 0) {
      listMount.innerHTML = `<div style="color: var(--text-muted); margin-top: 8px;">Aucune pièce justificative pour cette activité.</div>`;
      return;
    }
    if (visible.length === 0) {
      listMount.innerHTML = `<div style="color: var(--text-muted); margin-top: 8px;">Aucun fichier ne correspond à la recherche.</div>`;
      return;
    }
    listMount.innerHTML = `
      <ul class="supporting-docs-list">
        ${visible
          .map((doc, i) => {
            const thumb = thumbs.get(doc.path);
            return `
          <li>
            ${thumb ? `<img class="supporting-docs-thumb" src="${escapeHtml(thumb)}" alt="" />` : ""}
            <span>${escapeHtml(doc.name)}</span>
            <span class="supporting-docs-meta">${formatSize(doc.size)} · ${new Date(doc.lastModified).toLocaleDateString("fr-CA")}</span>
            <button type="button" class="btn btn-secondary" data-cloud-preview="${i}" style="padding: 4px 10px; font-size: 0.8rem;">Aperçu</button>
            <button type="button" class="btn btn-secondary" data-cloud-download="${i}" style="padding: 4px 10px; font-size: 0.8rem;">Ouvrir</button>
            ${canEdit ? `<button type="button" class="btn btn-danger" data-cloud-delete="${i}" style="padding: 4px 10px; font-size: 0.8rem;" aria-label="Supprimer ${escapeHtml(doc.name)}">Supprimer</button>` : ""}
          </li>`;
          })
          .join("")}
      </ul>`;

    listMount.querySelectorAll<HTMLElement>("[data-cloud-preview]").forEach(btn =>
      btn.addEventListener("click", async () => {
        try {
          await openFilePreviewModal(await downloadCloudDoc(visible[Number(btn.dataset.cloudPreview)]));
        } catch (e: any) {
          showToast("Impossible d'afficher l'aperçu : " + (e?.message || e), "error");
        }
      })
    );
    listMount.querySelectorAll<HTMLElement>("[data-cloud-download]").forEach(btn =>
      btn.addEventListener("click", async () => {
        try {
          triggerDownload(await downloadCloudDoc(visible[Number(btn.dataset.cloudDownload)]));
        } catch (e: any) {
          showToast("Impossible d'ouvrir le fichier : " + (e?.message || e), "error");
        }
      })
    );
    listMount.querySelectorAll<HTMLElement>("[data-cloud-delete]").forEach(btn =>
      btn.addEventListener("click", async () => {
        const doc = visible[Number(btn.dataset.cloudDelete)];
        if (!confirm(`Supprimer définitivement « ${doc.name} » des pièces justificatives ?`)) return;
        try {
          await deleteCloudDoc(doc);
          showToast("Fichier supprimé.", "success");
        } catch (e: any) {
          showToast("Suppression impossible : " + (e?.message || e), "error");
        }
        if (stillMounted(container)) renderCloudDocsStatus(act);
      })
    );
  };

  searchInput?.addEventListener("input", renderList);
  sortSelect?.addEventListener("change", renderList);
  container.querySelector("#cloud-docs-refresh-btn")?.addEventListener("click", () => renderCloudDocsStatus(act));
  container.querySelector("#cloud-docs-zip-btn")?.addEventListener("click", () => downloadAllAsZip(act.id, docs));

  const input = container.querySelector("#cloud-docs-input") as HTMLInputElement | null;
  input?.addEventListener("change", () => {
    const files = Array.from(input.files || []);
    input.value = "";
    upload(files);
  });

  const dropzone = container.querySelector("#cloud-docs-dropzone") as HTMLElement | null;
  if (dropzone) {
    dropzone.addEventListener("dragover", e => {
      e.preventDefault();
      dropzone.classList.add("drag-active");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag-active"));
    dropzone.addEventListener("drop", e => {
      e.preventDefault();
      dropzone.classList.remove("drag-active");
      upload(Array.from(e.dataTransfer?.files || []));
    });
  }

  renderList();
}
