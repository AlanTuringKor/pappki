// Verlauf im Browser (IndexedDB). Fällt auf den Arbeitsspeicher zurück, wenn der Browser nichts speichern darf.
let db = null;
const notfall = { chats: new Map(), arbeit: new Map() };
const bereit = new Promise((ok) => {
  try {
    const r = indexedDB.open("pappki", 1);
    r.onupgradeneeded = () => { r.result.createObjectStore("chats", { keyPath: "id" }); r.result.createObjectStore("arbeit", { keyPath: "id" }); };
    r.onsuccess = () => { db = r.result; ok(); };
    r.onerror = r.onblocked = () => ok();
  } catch { ok(); }
});
async function tu(laden, art, f) {
  await bereit;
  if (!db) return f(null);
  return new Promise((ok) => {
    try {
      const s = db.transaction(laden, art).objectStore(laden), r = f(s);
      r.onsuccess = () => ok(r.result); r.onerror = () => ok(null);
    } catch { ok(null); }
  });
}
export const alle = (l) => tu(l, "readonly", (s) => (s ? s.getAll() : [...notfall[l].values()])).then((x) => x || []);
export const lege = (l, o) => tu(l, "readwrite", (s) => (s ? s.put(o) : notfall[l].set(o.id, o)));
export const nimm = (l, id) => tu(l, "readwrite", (s) => (s ? s.delete(id) : notfall[l].delete(id)));
export const leere = (l) => tu(l, "readwrite", (s) => (s ? s.clear() : notfall[l].clear()));

export const merk = (k, v) => { try { v === undefined ? localStorage.removeItem("pk_" + k) : localStorage.setItem("pk_" + k, JSON.stringify(v)); } catch {} };
export const weiss = (k, sonst) => { try { const v = localStorage.getItem("pk_" + k); return v === null ? sonst : JSON.parse(v); } catch { return sonst; } };
