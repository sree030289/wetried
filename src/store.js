// Tiny key/value layer on Firestore. One document per key in the "kv" collection,
// value stored as a JSON string. subscribe() gives live updates to every device.
import { doc, getDoc, setDoc, onSnapshot, serverTimestamp } from "firebase/firestore";
import { db } from "./firebase";

const ref = (key) => doc(db, "kv", key);

export async function sGet(key) {
  try { const s = await getDoc(ref(key)); return s.exists() ? JSON.parse(s.data().value) : null; }
  catch (e) { console.warn("sGet", key, e); return null; }
}

export async function sSet(key, val) {
  try { await setDoc(ref(key), { value: JSON.stringify(val), updatedAt: serverTimestamp() }); return true; }
  catch (e) { console.warn("sSet", key, e); return false; }
}

// cb(value | null). Returns unsubscribe.
export function subscribe(key, cb) {
  return onSnapshot(ref(key), (s) => cb(s.exists() ? JSON.parse(s.data().value) : null), (e) => console.warn("subscribe", key, e));
}
