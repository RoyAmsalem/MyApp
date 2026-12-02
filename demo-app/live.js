// Live layer: conversations shared between the shopper's chat and the agent
// inbox through the artifact's `db` capability (realtime documents).
// convs/<id>            – one document per conversation (status, context, summary)
// convs/<id>/msgs/<mid> – the messages
// businesses/<id>       – businesses connected to the platform (console)
let dbPromise = null;
export function getDb() {
  return (dbPromise ??= window.claude?.use ? window.claude.use("db").catch(() => null) : Promise.resolve(null));
}

const created = new Set();
export async function saveConv(id, data) {
  const db = await getDb();
  if (!db) return false;
  const ref = db.doc("convs/" + id);
  try {
    if (created.has(id)) await ref.update({ ...data, updatedAt: Date.now() });
    else {
      const snap = await ref.get();
      if (snap.exists) await ref.update({ ...data, updatedAt: Date.now() });
      else await ref.set({ createdAt: Date.now(), status: "bot", unread: 0, ...data, updatedAt: Date.now() });
      created.add(id);
    }
    return true;
  } catch (e) {
    return false;
  }
}

export async function addMsg(id, msg) {
  const db = await getDb();
  if (!db) return false;
  try {
    await db.collection(`convs/${id}/msgs`).add({ t: Date.now(), ...msg });
    return true;
  } catch (e) {
    return false;
  }
}

export async function watchConv(id, cb) {
  const db = await getDb();
  if (!db) return () => {};
  return db.doc("convs/" + id).onSnapshot((s) => cb(s.exists ? s.data() : null), () => {});
}
export async function watchMsgs(id, cb) {
  const db = await getDb();
  if (!db) return () => {};
  return db.collection(`convs/${id}/msgs`).orderBy("t", "asc").limit(200).onSnapshot((s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => {});
}
export async function watchConvs(cb, onError) {
  const db = await getDb();
  if (!db) { onError?.("no-db"); return () => {}; }
  return db.collection("convs").orderBy("updatedAt", "desc").limit(60).onSnapshot((s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => onError?.(e.code));
}
export async function watchBusinesses(cb, onError) {
  const db = await getDb();
  if (!db) { onError?.("no-db"); return () => {}; }
  return db.collection("businesses").onSnapshot((s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), (e) => onError?.(e.code));
}
export async function saveBusiness(id, data, { create } = {}) {
  const db = await getDb();
  if (!db) return false;
  try {
    if (create) await db.doc("businesses/" + id).set({ ...data, createdAt: Date.now() });
    else await db.doc("businesses/" + id).update(data);
    return true;
  } catch (e) {
    return false;
  }
}

export const newId = (p = "c") => p + Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 6);
export const ago = (t) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  return s < 60 ? `לפני ${s} שנ'` : s < 3600 ? `לפני ${Math.round(s / 60)} דק'` : s < 86400 ? `לפני ${Math.round(s / 3600)} שע'` : `לפני ${Math.round(s / 86400)} ימים`;
};
