import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeFileName, docPath, activityFolder, isCloudDocsEnabled } from "../src/activities-dom/supporting-docs/cloud.ts";
import { filterAndSortDocs } from "../src/activities-dom/supporting-docs/cloud-status.ts";

test("sanitizeFileName removes accents and characters Supabase keys reject, keeping the extension", () => {
  assert.equal(sanitizeFileName("Facture été #3.pdf"), "Facture ete _3.pdf");
  assert.equal(sanitizeFileName("Reçu (salle B).JPG"), "Recu (salle B).JPG");
  const traversal = sanitizeFileName("../../secret.txt");
  assert.ok(!traversal.includes("/") && !traversal.startsWith("."), traversal);
  assert.ok(!sanitizeFileName("a/b\c.pdf").includes("/"));
});

test("sanitizeFileName never returns an empty or hidden name", () => {
  assert.equal(sanitizeFileName(""), "fichier");
  assert.equal(sanitizeFileName("...pdf"), "pdf");
});

test("docPath puts every file in its activity's folder", () => {
  assert.equal(docPath("2627-001", "Contrat signé.pdf"), "2627-001/Contrat signe.pdf");
  assert.equal(activityFolder("act 12"), "act_12");
});

test("online storage stays off outside the shared (cloud) version", () => {
  assert.equal(isCloudDocsEnabled(), false);
});

test("filterAndSortDocs searches by name and sorts by date, size or name", () => {
  const docs = [
    { name: "b-facture.pdf", path: "x/b", size: 300, lastModified: 2, contentType: "" },
    { name: "a-contrat.pdf", path: "x/a", size: 100, lastModified: 3, contentType: "" },
    { name: "c-recu.png", path: "x/c", size: 200, lastModified: 1, contentType: "" }
  ];
  assert.deepEqual(filterAndSortDocs(docs, "", "name-asc").map(d => d.name), ["a-contrat.pdf", "b-facture.pdf", "c-recu.png"]);
  assert.deepEqual(filterAndSortDocs(docs, "", "date-desc").map(d => d.name), ["a-contrat.pdf", "b-facture.pdf", "c-recu.png"]);
  assert.deepEqual(filterAndSortDocs(docs, "", "size-desc").map(d => d.name), ["b-facture.pdf", "c-recu.png", "a-contrat.pdf"]);
  assert.deepEqual(filterAndSortDocs(docs, "FACT", "name-asc").map(d => d.name), ["b-facture.pdf"]);
});
