import test from "node:test";
import assert from "node:assert/strict";
import { stableStringify, encodeForFirestore, decodeFromFirestore, isCloudMode } from "../src/state/cloud-store.ts";

test("stableStringify ignores object key order (Firestore doesn't preserve it)", () => {
  assert.equal(stableStringify({ b: 1, a: { d: 2, c: [3, { f: 4, e: 5 }] } }), stableStringify({ a: { c: [3, { e: 5, f: 4 }], d: 2 }, b: 1 }));
});

test("stableStringify keeps array order significant", () => {
  assert.notEqual(stableStringify([1, 2]), stableStringify([2, 1]));
});

test("encodeForFirestore drops undefined fields like a JSON backup would", () => {
  assert.deepEqual(encodeForFirestore({ a: 1, b: undefined, c: [{ d: undefined, e: "x" }] }), { a: 1, c: [{ e: "x" }] });
});

test("encodeForFirestore turns a top-level undefined into null", () => {
  assert.equal(encodeForFirestore(undefined), null);
});

test("nested arrays (rejected by Firestore) round-trip through a JSON string", () => {
  const value = { grid: [[1, 2], [3]] };
  const encoded = encodeForFirestore(value) as any;
  assert.equal(typeof encoded._json, "string");
  assert.deepEqual(decodeFromFirestore(encoded), value);
});

test("plain values pass through decodeFromFirestore unchanged", () => {
  assert.equal(decodeFromFirestore("dark"), "dark");
  assert.equal(decodeFromFirestore(7), 7);
  assert.deepEqual(decodeFromFirestore([{ a: 1 }]), [{ a: 1 }]);
  assert.deepEqual(decodeFromFirestore({ rooms: [] }), { rooms: [] });
});

test("cloud mode is off until a user signs in (tests and local mode use IndexedDB)", () => {
  assert.equal(isCloudMode(), false);
});

test("toCloudDocId makes reconciliation keys safe as Firestore document ids", async () => {
  const { toCloudDocId } = await import("../src/state/cloud-store.ts");
  const id = toCloudDocId("41000||FAC/2025-01");
  assert.ok(!id.includes("/"));
  assert.equal(decodeURIComponent(id), "41000||FAC/2025-01");
});
