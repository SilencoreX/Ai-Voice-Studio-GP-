// On-device model vault (IndexedDB). Shared by the UI and the engine worker.
const open = () => new Promise((ok, no) => {
  const r = indexedDB.open("vs-vault", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("f");
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((ok, no) => {
    const t = db.transaction("f", mode); let q;
    t.oncomplete = () => { db.close(); ok(q?.result); };
    t.onerror = t.onabort = () => { db.close(); no(t.error); };
    q = fn(t.objectStore("f"));
  });
};
export const vget = (k) => tx("readonly", (s) => s.get(k));
export const vput = (k, b) => tx("readwrite", (s) => s.put(b, k));
export const vdel = (k) => tx("readwrite", (s) => s.delete(k));
export const vlist = async () => {
  const db = await open();
  return new Promise((ok, no) => {
    const out = [], c = db.transaction("f").objectStore("f").openCursor();
    c.onsuccess = () => { const x = c.result; if (x) { out.push({ k: x.key, size: x.value.size }); x.continue(); } else { db.close(); ok(out); } };
    c.onerror = () => no(c.error);
  });
};
