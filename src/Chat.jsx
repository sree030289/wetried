import { useState, useEffect, useRef, useMemo } from "react";
import { sendMessage, reactToMessage, uploadImage, searchGifs, gifsEnabled } from "./chatStore";

const QUICK = ["❤️", "😂", "🔥", "👏", "😈", "😭"];
const EMOJI = {
  "😀": "😀 😃 😄 😁 😆 😅 🤣 😂 🙂 😉 😊 😇 🥰 😍 🤩 😘 😋 😜 🤪 🤗 🤭 🤫 🤔 😐 😏 😒 🙄 😬 😴 🤢 🤮 🥵 🥶 🥴 😵 🤯 🥳 😎 🧐 😕 😟 🙁 😮 😱 😢 😭 😤 😡 🤬 💀 👻 💩 🤡 😈 👿 🤖",
  "👋": "👋 🤚 ✋ 👌 🤌 ✌️ 🤞 🤟 🤘 🤙 👈 👉 👆 👇 ☝️ 👍 👎 ✊ 👊 👏 🙌 🤝 🙏 💪 🦵 👀 👁️ 🧠 🫀 💅 🤳 💃 🕺 🧘 🏃 🚶 🤸 🏋️ 🛌",
  "❤️": "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 💔 ❤️‍🔥 💕 💞 💓 💗 💖 💘 💝 ✨ ⭐ 🌟 💫 🔥 💥 💯 💤 💦 🎉 🎊 🎈 🏆 🥇 🥈 🥉 🎯 🎁 🎀",
  "🍫": "🍫 🍩 🍪 🎂 🧁 🍰 🍦 🍭 🍬 🍔 🍟 🍕 🌮 🍜 🍣 🍱 🥗 🥑 🍎 🍌 🍓 🍇 🍉 🥤 🧋 ☕ 🍵 🍺 🍷 🥂 🍸 💧 🚰 🥛",
  "🐶": "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🦄 🐝 🦋 🐌 🐢 🐍 🦖 🐙 🦀 🐬 🦩 🌵 🌻 🌈",
  "⚽": "⚽ 🏀 🏈 🎾 🏐 🏓 🏸 🥊 🥋 ⛳ 🏊 🚴 🧗 🛹 🎿 🏄 🎮 🎲 🧩 🎨 🎤 🎧 🎸 🎹 🥁 📚 📖 ✏️ 📱 📵 💻 ⏰ 🛒 🧹 🧺 🏡 🛵 🚗 ✈️",
};

const AVATAR_HUE = (name) => { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 70% 55%)`; };
const fmtTime = (ts) => new Date(ts).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const dayKey = (ts) => new Date(ts).toDateString();
const fmtDay = (ts) => { const d = new Date(ts), t = new Date(); if (d.toDateString() === t.toDateString()) return "Today"; t.setDate(t.getDate() - 1); if (d.toDateString() === t.toDateString()) return "Yesterday"; return d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" }); };

function renderText(text, me) {
  // @mentions highlighted, URLs clickable
  const parts = text.split(/(@[\w'-]+|https?:\/\/\S+)/g);
  return parts.map((p, i) => {
    if (p.startsWith("@")) return <span key={i} className={p.slice(1).toLowerCase() === me.toLowerCase() ? "mention me" : "mention"}>{p}</span>;
    if (/^https?:\/\//.test(p)) return <a key={i} href={p} target="_blank" rel="noreferrer">{p.replace(/^https?:\/\//, "").slice(0, 40)}{p.length > 48 ? "…" : ""}</a>;
    return p;
  });
}

export default function Chat({ group, me, members, messages }) {
  const gid = group.id;
  const [text, setText] = useState("");
  const [panel, setPanel] = useState(null); // emoji | gif | null
  const [gifQ, setGifQ] = useState(""), [gifs, setGifs] = useState([]), [gifLoading, setGifLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [reactFor, setReactFor] = useState(null);
  const [mentionQ, setMentionQ] = useState(null);
  const [error, setError] = useState("");
  const listRef = useRef(null), inputRef = useRef(null), fileRef = useRef(null), stickBottom = useRef(true);

  const mentionable = useMemo(() => members.filter((m) => m.toLowerCase() !== me.toLowerCase()), [members, me]);
  const mentionHits = mentionQ === null ? [] : mentionable.filter((m) => m.toLowerCase().startsWith(mentionQ.toLowerCase())).slice(0, 5);

  // stay pinned to the bottom unless the user has scrolled up
  useEffect(() => {
    const el = listRef.current; if (!el) return;
    if (stickBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, panel]);
  const onScroll = () => { const el = listRef.current; stickBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; };

  useEffect(() => {
    if (panel !== "gif") return;
    let live = true; setGifLoading(true);
    const t = setTimeout(() => searchGifs(gifQ.trim()).then((g) => live && setGifs(g)).catch(() => live && setGifs([])).finally(() => live && setGifLoading(false)), 300);
    return () => { live = false; clearTimeout(t); };
  }, [panel, gifQ]);

  const onType = (e) => {
    const v = e.target.value; setText(v);
    const before = v.slice(0, e.target.selectionStart);
    const m = before.match(/(?:^|\s)@([\w'-]*)$/);
    setMentionQ(m ? m[1] : null);
  };
  const pickMention = (name) => {
    const el = inputRef.current, pos = el.selectionStart;
    const before = text.slice(0, pos).replace(/@[\w'-]*$/, `@${name} `);
    setText(before + text.slice(pos)); setMentionQ(null);
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(before.length, before.length); });
  };
  const insertEmoji = (em) => {
    const el = inputRef.current, pos = el?.selectionStart ?? text.length;
    const next = text.slice(0, pos) + em + text.slice(pos); setText(next);
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos + em.length, pos + em.length); });
  };

  const send = async (payload) => {
    stickBottom.current = true; setError("");
    try {
      const mentions = payload.text ? [...payload.text.matchAll(/@([\w'-]+)/g)].map((m) => m[1]) : [];
      await sendMessage(gid, { name: me || "Anon", ...payload, ...(mentions.length ? { mentions } : {}) });
    } catch (e) { setError("Couldn't send — check your connection."); console.warn(e); }
  };
  const sendText = () => { const t = text.trim(); if (!t) return; setText(""); setMentionQ(null); setPanel(null); send({ type: "text", text: t }); };
  const sendGif = (g) => { setPanel(null); send({ type: "gif", url: g.url, w: g.w, h: g.h }); };
  const sendImage = async (file) => {
    if (!file) return; setUploading(true); setError("");
    try { const img = await uploadImage(gid, file); await send({ type: "image", ...img, text: text.trim() || undefined }); setText(""); }
    catch (e) { setError("Upload failed — is Firebase Storage enabled?"); console.warn(e); }
    finally { setUploading(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const onKey = (e) => {
    if (mentionHits.length && (e.key === "Enter" || e.key === "Tab")) { e.preventDefault(); pickMention(mentionHits[0]); return; }
    if (e.key === "Enter" && !e.shiftKey && !/Mobi|Android/i.test(navigator.userAgent)) { e.preventDefault(); sendText(); }
  };

  return (
    <main className="chat">
      <style>{CSS}</style>
      <div className="msgs" ref={listRef} onScroll={onScroll}>
        {!messages.length && <div className="cempty">Say hi to {group.icon} {group.name} 👋<br /><small>Photos, GIFs and @mentions all work here.</small></div>}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const newDay = !prev || dayKey(prev.ts) !== dayKey(m.ts);
          const mine = m.name === me;
          const chain = prev && !newDay && prev.name === m.name && prev.type !== "checkin" && m.ts - prev.ts < 5 * 60e3;
          const mentioned = m.mentions?.some((x) => x.toLowerCase() === me.toLowerCase());
          const rx = Object.entries(m.reactions || {}).filter(([, n]) => n > 0);
          return (
            <div key={m.id}>
              {newDay && <div className="daysep"><span>{fmtDay(m.ts)}</span></div>}
              {m.type === "checkin" ? (
                <div className="checkin-card">
                  <span className="av" style={{ background: AVATAR_HUE(m.name) }}>{m.name[0]}</span>
                  <div><b>{m.name}</b> posted Day {m.day} · <b className={m.score / m.of >= 0.75 ? "good" : m.score / m.of < 0.45 ? "bad" : ""}>{m.score}/{m.of}</b><small>{m.text}</small></div>
                </div>
              ) : (
                <div className={`row ${mine ? "mine" : ""} ${chain ? "chain" : ""} ${mentioned ? "pinged" : ""}`}>
                  {!mine && <span className="av" style={{ background: AVATAR_HUE(m.name), visibility: chain ? "hidden" : "visible" }}>{m.name[0]}</span>}
                  <div className="bubblewrap">
                    {!mine && !chain && <div className="sender">{m.name}</div>}
                    <div className={`bubble ${m.type}`} onDoubleClick={() => setReactFor(m.id)}>
                      {m.type === "image" && <img src={m.url} alt="" loading="lazy" style={{ aspectRatio: `${m.w}/${m.h}` }} onClick={() => setLightbox(m.url)} />}
                      {m.type === "gif" && <img src={m.url} alt="GIF" loading="lazy" style={{ aspectRatio: `${m.w}/${m.h}` }} />}
                      {m.text && <p>{renderText(m.text, me)}</p>}
                      <time>{fmtTime(m.ts)}{m.pending ? " · sending" : ""}</time>
                    </div>
                    <div className="rxrow">
                      {rx.map(([e, n]) => <button key={e} onClick={() => reactToMessage(gid, m.id, e)}>{e}<b>{n}</b></button>)}
                      <button className="addrx" onClick={() => setReactFor(reactFor === m.id ? null : m.id)} aria-label="React">＋</button>
                    </div>
                    {reactFor === m.id && (
                      <div className="quick" onMouseLeave={() => setReactFor(null)}>
                        {QUICK.map((e) => <button key={e} onClick={() => { reactToMessage(gid, m.id, e); setReactFor(null); }}>{e}</button>)}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {error && <div className="cerr">{error}</div>}

      {mentionHits.length > 0 && (
        <div className="mentions">
          {mentionHits.map((n) => <button key={n} onClick={() => pickMention(n)}><span className="av" style={{ background: AVATAR_HUE(n) }}>{n[0]}</span>{n}</button>)}
        </div>
      )}

      <div className="composer">
        <button className="icon" onClick={() => setPanel(panel === "emoji" ? null : "emoji")} aria-label="Emoji" aria-pressed={panel === "emoji"}>😊</button>
        <textarea ref={inputRef} rows={1} value={text} onChange={onType} onKeyDown={onKey} placeholder={`Message ${group.name}… @ to tag`} />
        {gifsEnabled && <button className="icon gifbtn" onClick={() => setPanel(panel === "gif" ? null : "gif")} aria-label="GIF" aria-pressed={panel === "gif"}>GIF</button>}
        <button className="icon" onClick={() => fileRef.current?.click()} disabled={uploading} aria-label="Photo">{uploading ? "⏳" : "📷"}</button>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => sendImage(e.target.files?.[0])} />
        <button className="send" onClick={sendText} disabled={!text.trim()} aria-label="Send">➤</button>
      </div>

      {panel === "emoji" && (
        <div className="panel">
          {Object.entries(EMOJI).map(([k, list]) => (
            <div key={k} className="egroup">
              {list.split(" ").map((em) => <button key={em} onClick={() => insertEmoji(em)}>{em}</button>)}
            </div>
          ))}
        </div>
      )}
      {panel === "gif" && (
        <div className="panel gifpanel">
          <input autoFocus value={gifQ} onChange={(e) => setGifQ(e.target.value)} placeholder="Search Tenor GIFs… (try: cake, cheers, sinner)" />
          <div className="gifgrid">
            {gifLoading && !gifs.length ? <div className="cempty">Loading…</div> : gifs.map((g) => <img key={g.id} src={g.url} alt="" onClick={() => sendGif(g)} loading="lazy" />)}
          </div>
        </div>
      )}

      {lightbox && <div className="lightbox" onClick={() => setLightbox(null)}><img src={lightbox} alt="" /><a href={lightbox} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>Open full size ↗</a></div>}
    </main>
  );
}

const CSS = `
.chat{display:flex;flex-direction:column;height:calc(100vh - 170px);height:calc(100dvh - 170px);padding:0 10px;position:relative}
.msgs{flex:1;overflow-y:auto;padding:6px 4px 10px;display:flex;flex-direction:column;gap:2px;-webkit-overflow-scrolling:touch}
.cempty{padding:30px 16px;text-align:center;color:var(--muted);font-weight:700;margin:auto}
.cempty small{display:block;font-weight:600;font-size:12px;margin-top:4px}
.daysep{display:flex;justify-content:center;margin:14px 0 8px}
.daysep span{background:#E6DEFF;color:var(--ink);font-size:11px;font-weight:800;border-radius:999px;padding:3px 10px;letter-spacing:.06em;text-transform:uppercase}
.row{display:flex;align-items:flex-end;gap:6px;margin-top:8px;max-width:88%}
.row.chain{margin-top:2px}
.row.mine{margin-left:auto;flex-direction:row-reverse}
.row.pinged .bubble{box-shadow:0 0 0 2px var(--gold)}
.av{width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:800;font-family:'Fredoka',sans-serif;font-size:14px;flex:none}
.bubblewrap{display:flex;flex-direction:column;align-items:flex-start;min-width:0;position:relative}
.mine .bubblewrap{align-items:flex-end}
.sender{font-size:11px;font-weight:800;color:var(--muted);margin:0 0 2px 10px}
.bubble{background:#fff;border:2px solid var(--line);border-radius:18px 18px 18px 6px;padding:8px 12px 6px;max-width:100%;position:relative}
.mine .bubble{background:var(--ink);color:#fff;border-color:var(--ink);border-radius:18px 18px 6px 18px}
.bubble p{margin:0;font-size:15px;line-height:1.35;white-space:pre-wrap;word-break:break-word}
.bubble time{display:block;font-size:10px;font-weight:700;opacity:.55;margin-top:3px;text-align:right}
.bubble.image,.bubble.gif{padding:4px}
.bubble.image p,.bubble.gif p{padding:4px 8px 0}
.bubble.image time,.bubble.gif time{padding:0 8px 2px}
.bubble img{display:block;max-width:min(260px,70vw);width:100%;border-radius:13px;background:#F4F0FF;cursor:zoom-in}
.bubble.gif img{cursor:default}
.mention{color:var(--pink);font-weight:800}
.mine .mention{color:#FFC2DA}
.mention.me{background:var(--gold);color:var(--ink);border-radius:6px;padding:0 4px}
.bubble a{color:inherit;text-decoration:underline}
.rxrow{display:flex;gap:4px;margin-top:-6px;flex-wrap:wrap;padding:0 6px}
.rxrow button{border:1.5px solid var(--line);background:#fff;border-radius:999px;padding:1px 7px;font-size:12px;cursor:pointer;display:flex;gap:3px;align-items:center;font-family:inherit}
.rxrow button b{font-size:11px;color:var(--muted)}
.rxrow .addrx{color:var(--muted);font-weight:800;padding:1px 8px;opacity:.7}
.quick{position:absolute;bottom:100%;margin-bottom:4px;background:#fff;border:2px solid var(--line);border-radius:999px;padding:4px 6px;display:flex;gap:2px;box-shadow:0 6px 20px rgba(42,30,69,.15);z-index:5}
.mine .quick{right:0}
.quick button{border:0;background:none;font-size:22px;cursor:pointer;padding:2px 4px;transition:transform .1s}
.quick button:active{transform:scale(1.4)}
.checkin-card{display:flex;align-items:center;gap:10px;background:#FFF4CC;border:1.5px dashed var(--gold);border-radius:14px;padding:8px 12px;margin:10px auto 2px;max-width:92%;font-size:13px}
.checkin-card div{display:flex;flex-direction:column;line-height:1.25}
.checkin-card small{color:var(--muted);font-weight:600;font-size:12px}
.checkin-card .good{color:var(--green)}.checkin-card .bad{color:var(--pink)}
.cerr{background:#FFE4EE;color:#B0104F;font-weight:700;font-size:13px;border-radius:12px;padding:8px 12px;margin:4px 0}
.mentions{display:flex;gap:6px;overflow-x:auto;padding:6px 2px}
.mentions button{display:flex;align-items:center;gap:6px;border:2px solid var(--line);background:#fff;border-radius:999px;padding:4px 10px 4px 4px;font:inherit;font-weight:800;font-size:13px;color:var(--ink);cursor:pointer;white-space:nowrap}
.mentions .av{width:22px;height:22px;font-size:11px}
.composer{display:flex;align-items:flex-end;gap:4px;background:#fff;border:2px solid var(--line);border-radius:22px;padding:4px;margin-top:4px}
.composer textarea{flex:1;border:0;background:none;font:inherit;font-size:16px;font-weight:600;color:var(--ink);resize:none;padding:8px 6px;max-height:110px;min-width:0;outline:none;field-sizing:content}
.composer .icon{border:0;background:none;font-size:22px;width:40px;height:40px;border-radius:50%;cursor:pointer;flex:none;display:grid;place-items:center}
.composer .icon[aria-pressed="true"]{background:#F4F0FF}
.composer .gifbtn{font-family:'Fredoka',sans-serif;font-size:13px;font-weight:700;color:var(--ink);border:2px solid var(--ink);border-radius:8px;width:36px;height:26px;margin:7px 2px}
.composer .send{border:0;background:var(--pink);color:#fff;width:40px;height:40px;border-radius:50%;font-size:18px;cursor:pointer;flex:none;transition:transform .1s}
.composer .send:disabled{background:#E4DCF7;color:#fff}
.composer .send:active{transform:scale(.92)}
.panel{background:#fff;border:2px solid var(--line);border-radius:18px;margin-top:6px;max-height:220px;overflow-y:auto;padding:6px}
.egroup{display:grid;grid-template-columns:repeat(8,1fr);border-bottom:1px solid var(--line);padding:4px 0}
.egroup:last-child{border:0}
.egroup button{border:0;background:none;font-size:24px;padding:4px 0;cursor:pointer;border-radius:8px}
.egroup button:active{background:#F4F0FF}
.gifpanel input{width:100%;border:2px solid var(--line);border-radius:12px;padding:8px 12px;font:inherit;font-weight:700;font-size:15px;margin-bottom:6px;color:var(--ink)}
.gifgrid{columns:2;column-gap:6px}
.gifgrid img{width:100%;border-radius:10px;margin-bottom:6px;cursor:pointer;background:#F4F0FF;display:block}
.lightbox{position:fixed;inset:0;background:rgba(20,12,40,.92);z-index:100;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;cursor:zoom-out}
.lightbox img{max-width:96vw;max-height:84vh;border-radius:12px}
.lightbox a{color:#fff;font-weight:800;font-size:13px}
@media (prefers-reduced-motion:reduce){.quick button,.composer .send{transition:none}}
`;
