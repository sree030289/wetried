// Chat messages live in groups/{gid}/messages. Images go to Firebase Storage under chat/{gid}/.
import { collection, addDoc, doc, updateDoc, onSnapshot, query, orderBy, limitToLast, serverTimestamp, increment } from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";
import { db, storage } from "./firebase";

const col = (gid) => collection(db, "groups", gid, "messages");

export function subscribeMessages(gid, cb, max = 200) {
  const q = query(col(gid), orderBy("ts"), limitToLast(max));
  return onSnapshot(q, (snap) => cb(snap.docs.map((d) => ({ id: d.id, ...d.data(), pending: d.metadata.hasPendingWrites }))),
    (e) => console.warn("chat", e));
}

export function sendMessage(gid, msg) {
  return addDoc(col(gid), { ...msg, ts: Date.now(), createdAt: serverTimestamp(), reactions: {} });
}

export function reactToMessage(gid, mid, emoji) {
  return updateDoc(doc(db, "groups", gid, "messages", mid), { [`reactions.${emoji}`]: increment(1) });
}

// Shrink on-device before upload: phones shoot 4–12 MB photos, chat needs ~200 KB.
export async function uploadImage(gid, file, maxSide = 1280, quality = 0.82) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  canvas.getContext("2d").drawImage(bmp, 0, 0, w, h);
  const blob = await new Promise((res) => canvas.toBlob(res, "image/jpeg", quality));
  const path = `chat/${gid}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
  const r = ref(storage, path);
  await uploadBytes(r, blob, { contentType: "image/jpeg" });
  return { url: await getDownloadURL(r), w, h };
}

// Tenor v2 (free key: https://developers.google.com/tenor/guides/quickstart). GIF button hides without a key.
const TENOR = import.meta.env.VITE_TENOR_KEY;
export const gifsEnabled = !!TENOR;
export async function searchGifs(q) {
  if (!TENOR) return [];
  const base = q ? `https://tenor.googleapis.com/v2/search?q=${encodeURIComponent(q)}` : "https://tenor.googleapis.com/v2/featured?";
  const r = await fetch(`${base}&key=${TENOR}&client_key=winners_sinners&limit=24&media_filter=tinygif&contentfilter=medium`);
  const j = await r.json();
  return (j.results || []).map((g) => ({ id: g.id, url: g.media_formats.tinygif.url, w: g.media_formats.tinygif.dims[0], h: g.media_formats.tinygif.dims[1] }));
}
