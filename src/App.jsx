import { useState, useEffect, useMemo, useRef } from "react";
import { sSet, subscribe } from "./store";
import { subscribeMessages, sendMessage } from "./chatStore";
import Chat from "./Chat";

// ── Habit library: pick from these or add your own when creating a group ─────
const HABIT_LIBRARY = [
  { key: "steps", emoji: "🚶", label: "Steps" },
  { key: "exercise", emoji: "🏋️", label: "Exercise" },
  { key: "alcohol", emoji: "🍷", label: "No alcohol" },
  { key: "water", emoji: "💧", label: "Water" },
  { key: "sleep", emoji: "😴", label: "Sleep" },
  { key: "sweets", emoji: "🍫", label: "No sweets" },
  { key: "junk", emoji: "🍔", label: "No junk / soft drink" },
  { key: "veg", emoji: "🥗", label: "Fruit & veg" },
  { key: "takeaway", emoji: "🥡", label: "No takeaway" },
  { key: "screens", emoji: "📵", label: "Screens off by 10pm" },
  { key: "meditate", emoji: "🧘", label: "Meditate" },
  { key: "read", emoji: "📖", label: "Read 20 min" },
  { key: "coffee", emoji: "☕", label: "Max 2 coffees" },
  { key: "early", emoji: "🌅", label: "Up before 7" },
  { key: "vitamins", emoji: "💊", label: "Vitamins" },
  { key: "shopping", emoji: "🛒", label: "No online shopping" },
  { key: "tidy", emoji: "🧹", label: "10-min tidy" },
  { key: "family", emoji: "👨‍👩‍👧", label: "Family time" },
  { key: "nospend", emoji: "💰", label: "No-spend day" },
  { key: "skincare", emoji: "🧴", label: "Skincare" },
];
const ICONS = ["🏆", "🔥", "🥑", "🧘", "🏃", "💪", "🍼", "👶", "🍷", "☕", "🌈", "🐣", "🦄", "🧁", "🌻", "🐝", "⚡", "🎯", "🧸", "🏡"];
const DEFAULT_FEATURES = { streaks: true, sinner: true, reactions: true, confetti: true, roasts: true };
const FEATURE_INFO = [
  ["streaks", "🔥 Streaks", "Count days in a row at the pass mark"],
  ["sinner", "😈 Sinner of the group", "Name and shame the lowest scorer"],
  ["roasts", "🌵 Roasts", "Cheeky one-liners on every post"],
  ["reactions", "👏 Reactions", "Tap emoji on each other's posts"],
  ["confetti", "🎉 Confetti", "Sparkles when you post"],
];
const REACTIONS = ["🔥", "👏", "😂", "😈"];
const GROUPS_KEY = "squad:groups:v2";
const postsKey = (gid) => `squad:posts:v2:${gid}`;

// nickname for the person who misses a habit most
const SHAME = {
  water: "Cactus", sweets: "Sweet tooth", alcohol: "Wine o'clock", sleep: "Night owl", screens: "Doom scroller",
  takeaway: "Uber regular", junk: "Snack attack", exercise: "Couch potato", steps: "Sofa loyalist", veg: "Veg dodger",
  coffee: "Over-caffeinated", early: "Snooze button", shopping: "Cart addict", nospend: "Big spender", tidy: "Chaos goblin",
};
const ROAST = {
  water: "cactus mode 🌵", sweets: "the chocolate won 🍫", alcohol: "wine o'clock 🍷", takeaway: "Uber Eats sends regards 🛵",
  sleep: "running on coffee ☕", screens: "doom-scrolled 📱", exercise: "gym was closed (it wasn't) 🛋️", steps: "the couch called 🛋️",
  coffee: "vibrating at 4pm ☕", shopping: "parcel incoming 📦", early: "snoozed into oblivion ⏰", tidy: "lived in the chaos 🧺",
};

// ── Seeded demo data ─────────────────────────────────────────────────────────
function mulberry(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function defaultGroup() {
  return {
    id: "mums-10", name: "Mums' 10-point challenge", icon: "🧁",
    habits: HABIT_LIBRARY.slice(0, 10), pass: 8, features: { ...DEFAULT_FEATURES }, createdAt: Date.now(),
  };
}
function seedPosts(group) {
  const H = group.habits;
  const rnd = mulberry(42);
  const people = [
    { name: "Priya", base: 0.9 },
    { name: "Meg", base: 0.8, always: { sweets: false } },
    { name: "Ana", base: 0.45, rising: true },
    { name: "Lulu", base: 0.65, always: { water: false } },
  ];
  const posts = [];
  for (let day = 1; day <= 5; day++) {
    people.forEach((p, i) => {
      const prob = p.rising ? p.base + day * 0.12 : p.base;
      const checks = H.map((h) => (p.always && h.key in p.always ? p.always[h.key] : rnd() < prob));
      posts.push(mkPost(p.name, day, checks, day * 10 + i));
    });
  }
  posts.push(mkPost("You", 5, H.map((h) => !["water", "sweets"].includes(h.key)), 999));
  posts.push(mkPost("You", 4, H.map((h) => h.key !== "alcohol"), 998));
  posts.push(mkPost("You", 3, H.map(() => true), 997));
  return posts;
}
function mkPost(name, day, checks, order) {
  const score = checks.filter(Boolean).length;
  return { id: `${name}-${day}-${order}`, name, day, checks, score, order, reactions: {} };
}

// ── Copy ─────────────────────────────────────────────────────────────────────
function verdict(post, group) {
  const H = group.habits, n = H.length, pct = post.score / n;
  const missed = H.filter((h, i) => !post.checks[i]);
  const bits = missed.map((h) => ROAST[h.key] || `skipped ${h.label.toLowerCase()} ${h.emoji}`);
  if (!group.features.roasts) {
    if (post.score === n) return "Perfect day ✨";
    return missed.length ? `Missed: ${missed.map((h) => h.emoji).join(" ")}` : "";
  }
  if (post.score === n) return "Halo status. Perfect day 😇✨";
  if (pct >= 0.75) return `Solid. ${bits[0] ? "Only crime: " + bits[0] + "." : "The group is watching 👀"}`;
  if (pct >= 0.45) return `Meh day. ${bits.slice(0, 2).join(", ")}. Tomorrow's a new page 🌤️`;
  return `Sinner alert 😈 ${bits.slice(0, 3).join(", ")}. Someone bring cake.`;
}

// ── Stats ────────────────────────────────────────────────────────────────────
function computeStats(posts, group) {
  const H = group.habits, PASS = group.pass, F = group.features;
  const byName = {};
  posts.forEach((p) => (byName[p.name] ||= []).push(p));
  const rows = Object.entries(byName).map(([name, ps]) => {
    ps.sort((a, b) => a.day - b.day);
    const total = ps.reduce((s, p) => s + p.score, 0);
    let streak = 0;
    for (let i = ps.length - 1; i >= 0; i--) {
      const contiguous = i === ps.length - 1 || ps[i + 1].day === ps[i].day + 1;
      if (ps[i].score >= PASS && contiguous) streak++; else break;
    }
    let best = 0, run = 0, prevDay = null;
    ps.forEach((p) => {
      run = p.score >= PASS ? (prevDay === null || p.day === prevDay + 1 ? run + 1 : 1) : 0;
      best = Math.max(best, run); prevDay = p.day;
    });
    const misses = {};
    H.forEach((h, i) => (misses[h.key] = ps.filter((p) => !p.checks[i]).length));
    const last = ps[ps.length - 1], prev = ps[ps.length - 2];
    return { name, total, days: ps.length, avg: total / ps.length, streak, best, misses, delta: prev ? last.score - prev.score : 0, perfect: ps.filter((p) => p.score === H.length).length, last };
  });
  rows.sort((a, b) => b.total - a.total || b.streak - a.streak);

  const titles = {};
  const give = (name, t) => (titles[name] ||= []).push(t);
  const top = (fn, min) => { const r = [...rows].sort((a, b) => fn(b) - fn(a))[0]; return r && fn(r) >= min ? r : null; };
  let r;
  if (rows.length) give(rows[0].name, { e: "🏆", t: "Winner" });
  if (F.sinner && rows.length > 1) give(rows[rows.length - 1].name, { e: "😈", t: "Sinner" });
  if (F.streaks && (r = top((x) => x.streak, 3))) give(r.name, { e: "🔥", t: `${r.streak}-day streak queen` });
  if ((r = top((x) => x.delta, 3))) give(r.name, { e: "🚀", t: "Comeback kid" });
  if ((r = top((x) => x.perfect, 1))) give(r.name, { e: "😇", t: "Halo" });
  if (F.sinner) {
    // top misser of each habit, worst four habits only
    const worst = [...H].sort((a, b) => rows.reduce((s, x) => s + x.misses[b.key], 0) - rows.reduce((s, x) => s + x.misses[a.key], 0)).slice(0, 4);
    worst.forEach((h) => { if ((r = top((x) => x.misses[h.key], 2))) give(r.name, { e: h.emoji, t: SHAME[h.key] || `${h.label} dodger` }); });
  }
  return { rows, titles };
}

// ── Confetti ─────────────────────────────────────────────────────────────────
function Confetti({ burst, big }) {
  const [bits, setBits] = useState([]);
  useEffect(() => {
    if (!burst) return;
    const n = big ? 90 : 45, colors = ["#FFB800", "#FF3D8A", "#22B573", "#5B8CFF", "#FF7A00", "#B36BFF"];
    setBits(Array.from({ length: n }, (_, i) => ({
      i, x: 50 + (Math.random() - 0.5) * 30, dx: (Math.random() - 0.5) * 120, dy: -(40 + Math.random() * 60),
      c: colors[i % colors.length], r: Math.random() * 720, s: 6 + Math.random() * 8, d: 0.9 + Math.random() * 0.8, shape: i % 3,
    })));
    const t = setTimeout(() => setBits([]), 2200);
    return () => clearTimeout(t);
  }, [burst, big]);
  if (!bits.length) return null;
  return (
    <div className="confetti" aria-hidden>
      {bits.map((b) => (
        <span key={b.i} style={{ left: `${b.x}%`, background: b.c, width: b.s, height: b.shape === 1 ? b.s * 0.5 : b.s, borderRadius: b.shape === 2 ? "50%" : 2, "--dx": `${b.dx}vw`, "--dy": `${b.dy}vh`, "--r": `${b.r}deg`, animationDuration: `${b.d}s` }} />
      ))}
    </div>
  );
}

// ── App ──────────────────────────────────────────────────────────────────────
export default function App() {
  const [groups, setGroups] = useState([]);
  const [postsBy, setPostsBy] = useState({});
  const [active, setActive] = useState(null); // group id
  const [screen, setScreen] = useState("home"); // home | create | edit | group
  const [loaded, setLoaded] = useState(false);
  const [me, setMe] = useState("You");
  const [toast, setToast] = useState("");
  const [burst, setBurst] = useState(0);
  const [bigBurst, setBigBurst] = useState(false);

  const postSubs = useRef({});
  useEffect(() => {
    let seeded = false;
    const unsub = subscribe(GROUPS_KEY, async (gs) => {
      if (!gs || !gs.length) {
        if (seeded) return; seeded = true;
        const g = defaultGroup();
        await sSet(postsKey(g.id), seedPosts(g));
        await sSet(GROUPS_KEY, [g]);
        return;
      }
      setGroups(gs); setLoaded(true);
      // keep one live subscription per group's posts
      gs.forEach((g) => {
        if (postSubs.current[g.id]) return;
        postSubs.current[g.id] = subscribe(postsKey(g.id), (ps) => setPostsBy((pb) => ({ ...pb, [g.id]: ps || [] })));
      });
      Object.keys(postSubs.current).forEach((id) => {
        if (!gs.some((g) => g.id === id)) { postSubs.current[id](); delete postSubs.current[id]; }
      });
    });
    return () => { unsub(); Object.values(postSubs.current).forEach((u) => u()); };
  }, []);

  // remember who I am on this device
  useEffect(() => { try { const m = localStorage.getItem("ws:me"); if (m) setMe(m); } catch {} }, []);
  useEffect(() => { try { localStorage.setItem("ws:me", me); } catch {} }, [me]);

  const say = (m) => { setToast(m); setTimeout(() => setToast(""), 2500); };
  const saveGroups = (gs) => { setGroups(gs); sSet(GROUPS_KEY, gs); };
  const savePosts = (gid, ps) => { setPostsBy((pb) => ({ ...pb, [gid]: ps })); sSet(postsKey(gid), ps); };

  const createGroup = (g) => {
    const id = `${g.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 24)}-${Date.now().toString(36)}`;
    const group = { ...g, id, createdAt: Date.now() };
    saveGroups([...groups, group]); savePosts(id, []);
    setActive(id); setScreen("group"); say(`${g.icon} ${g.name} created`);
  };
  const updateGroup = (g) => { saveGroups(groups.map((x) => (x.id === g.id ? g : x))); setScreen("group"); say("Group updated"); };
  const deleteGroup = (gid) => {
    saveGroups(groups.filter((x) => x.id !== gid)); setActive(null); setScreen("home"); say("Group deleted");
  };

  const group = groups.find((g) => g.id === active);
  const posts = postsBy[active] || [];

  const postDay = (day, checks) => {
    const name = me.trim() || "Anon";
    const next = [...posts.filter((p) => !(p.name === name && p.day === day)), mkPost(name, day, checks, Date.now())];
    savePosts(group.id, next);
    const score = checks.filter(Boolean).length;
    if (group.features.confetti) { setBigBurst(score === group.habits.length); setBurst((b) => b + 1); }
    const s = computeStats(next, group).rows.find((r) => r.name === name);
    say(score === group.habits.length ? "PERFECT DAY! 🎉" : group.features.streaks && s?.streak >= 3 ? `${s.streak} in a row 🔥` : "Posted to the group");
    sendMessage(group.id, { type: "checkin", name, day, score, of: group.habits.length, text: verdict({ checks, score }, group) }).catch(() => {});
  };
  const react = (id, e) => savePosts(group.id, posts.map((p) => (p.id === id ? { ...p, reactions: { ...p.reactions, [e]: (p.reactions[e] || 0) + 1 } } : p)));

  return (
    <div className="app">
      <style>{CSS}</style>
      <Confetti burst={burst} big={bigBurst} />
      {toast && <div className="toast">{toast}</div>}
      {!loaded ? <div className="empty">Loading…</div>
        : screen === "home" ? <Home groups={groups} postsBy={postsBy} me={me} setMe={setMe} open={(id) => { setActive(id); setScreen("group"); }} onNew={() => setScreen("create")} />
        : screen === "create" ? <GroupForm onCancel={() => setScreen("home")} onSave={createGroup} />
        : screen === "edit" ? <GroupForm group={group} locked={posts.length > 0} onCancel={() => setScreen("group")} onSave={updateGroup} onDelete={() => deleteGroup(group.id)} />
        : <GroupApp group={group} posts={posts} me={me} onBack={() => setScreen("home")} onEdit={() => setScreen("edit")} onPost={postDay} onReact={react} onReset={() => savePosts(group.id, group.id === "mums-10" ? seedPosts(group) : [])} />}
    </div>
  );
}

// ── Home: all groups ─────────────────────────────────────────────────────────
function useInstall() {
  const [evt, setEvt] = useState(null);
  const [ios, setIos] = useState(false);
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone;
    if (standalone) return;
    const h = (e) => { e.preventDefault(); setEvt(e); };
    window.addEventListener("beforeinstallprompt", h);
    if (/iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream) setIos(true);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  const install = async () => { if (!evt) return; evt.prompt(); await evt.userChoice; setEvt(null); };
  return { canInstall: !!evt, ios, install };
}

function Home({ groups, postsBy, me, setMe, open, onNew }) {
  const { canInstall, ios, install } = useInstall();
  return (
    <main className="home">
      <header className="top">
        <div><div className="eyebrow">Your challenges</div><h1>Winners <span>&</span> Sinners</h1></div>
      </header>
      <label className="melabel">You are
        <input value={me} onChange={(e) => setMe(e.target.value)} maxLength={14} />
      </label>
      <div className="glist">
        {groups.map((g) => {
          const ps = postsBy[g.id] || [];
          const st = computeStats(ps, g);
          const people = st.rows.length, days = ps.length ? Math.max(...ps.map((p) => p.day)) : 0;
          return (
            <button key={g.id} className="gcard" onClick={() => open(g.id)}>
              <span className="gicon">{g.icon}</span>
              <span className="gmeta">
                <b>{g.name}</b>
                <small>{g.habits.length} habits · {people ? `${people} posting · day ${days}` : "no posts yet"}</small>
                {st.rows[0] && <small className="lead">🏆 {st.rows[0].name} leads with {st.rows[0].total} pts</small>}
              </span>
              <span className="chev">›</span>
            </button>
          );
        })}
        <button className="gcard new" onClick={onNew}><span className="gicon">＋</span><span className="gmeta"><b>New group</b><small>Your own icon, habits and rules</small></span></button>
      </div>
      {canInstall && <button className="install" onClick={install}>📲 Add to home screen</button>}
      {ios && !canInstall && <p className="fine">📲 On iPhone: tap Share, then <b>Add to Home Screen</b> to use this as an app.</p>}
      <p className="fine">Groups are shared with everyone who has this link.</p>
    </main>
  );
}

// ── Create / edit group ──────────────────────────────────────────────────────
function GroupForm({ group, locked, onCancel, onSave, onDelete }) {
  const editing = !!group;
  const [name, setName] = useState(group?.name || "");
  const [icon, setIcon] = useState(group?.icon || "🔥");
  const [habits, setHabits] = useState(group?.habits || HABIT_LIBRARY.slice(0, 5));
  const [pass, setPass] = useState(group?.pass || 4);
  const [features, setFeatures] = useState(group?.features || { ...DEFAULT_FEATURES });
  const [cEmoji, setCEmoji] = useState(""), [cLabel, setCLabel] = useState("");
  const [confirmDel, setConfirmDel] = useState(false);

  const has = (k) => habits.some((h) => h.key === k);
  const toggleHabit = (h) => {
    if (locked) return;
    const next = has(h.key) ? habits.filter((x) => x.key !== h.key) : [...habits, h];
    setHabits(next); setPass((p) => Math.min(p, next.length) || 1);
  };
  const addCustom = () => {
    if (!cEmoji.trim() || !cLabel.trim()) return;
    const key = "c-" + cLabel.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now().toString(36);
    setHabits([...habits, { key, emoji: cEmoji.trim(), label: cLabel.trim() }]); setCEmoji(""); setCLabel("");
  };
  const ok = name.trim() && habits.length >= 2;
  const save = () => ok && onSave({ ...(group || {}), name: name.trim(), icon, habits, pass: Math.min(Math.max(1, pass), habits.length), features });

  return (
    <main className="form">
      <header className="top small">
        <button className="back" onClick={onCancel}>‹ Back</button>
        <h2>{editing ? "Edit group" : "New group"}</h2>
      </header>

      <div className="preview"><span className="gicon">{icon}</span><b>{name || "Group name"}</b><small>{habits.length} habits · pass at {Math.min(pass, habits.length) || 1}/{habits.length}</small></div>

      <label className="field">Group name<input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Kinder mums, Office crew, Sisters" maxLength={32} /></label>

      <div className="field"><span>Icon</span>
        <div className="icons">
          {ICONS.map((i) => <button key={i} className={icon === i ? "ic on" : "ic"} onClick={() => setIcon(i)} aria-pressed={icon === i}>{i}</button>)}
          <input className="ic free" value={ICONS.includes(icon) ? "" : icon} placeholder="…" maxLength={4} onChange={(e) => e.target.value && setIcon(e.target.value)} aria-label="Custom icon" />
        </div>
      </div>

      <div className="field"><span>Habits {locked && <em>— locked once the group has posts</em>}</span>
        <div className="chips">
          {HABIT_LIBRARY.map((h) => <button key={h.key} className={has(h.key) ? "chip on" : "chip"} onClick={() => toggleHabit(h)} disabled={locked} aria-pressed={has(h.key)}>{h.emoji} {h.label}</button>)}
          {habits.filter((h) => h.key.startsWith("c-")).map((h) => <button key={h.key} className="chip on custom" onClick={() => toggleHabit(h)} disabled={locked}>{h.emoji} {h.label} ✕</button>)}
        </div>
        {!locked && (
          <div className="custom">
            <input value={cEmoji} onChange={(e) => setCEmoji(e.target.value)} placeholder="🎸" maxLength={4} aria-label="Custom habit emoji" />
            <input value={cLabel} onChange={(e) => setCLabel(e.target.value)} placeholder="Add your own, e.g. Practise guitar" maxLength={28} onKeyDown={(e) => e.key === "Enter" && addCustom()} aria-label="Custom habit name" />
            <button onClick={addCustom} disabled={!cEmoji.trim() || !cLabel.trim()}>Add</button>
          </div>
        )}
      </div>

      <div className="field"><span>Pass mark <em>— a day counts for streaks at this score</em></span>
        <div className="passrow">
          <input type="range" min={1} max={Math.max(1, habits.length)} value={Math.min(pass, habits.length) || 1} onChange={(e) => setPass(+e.target.value)} />
          <b>{Math.min(pass, habits.length) || 1}/{habits.length}</b>
        </div>
      </div>

      <div className="field"><span>Features</span>
        <ul className="feats">
          {FEATURE_INFO.map(([k, t, d]) => (
            <li key={k}>
              <div><b>{t}</b><small>{d}</small></div>
              <button role="switch" aria-checked={features[k]} className={features[k] ? "sw on" : "sw"} onClick={() => setFeatures({ ...features, [k]: !features[k] })}><i /></button>
            </li>
          ))}
        </ul>
      </div>

      <button className="cta" disabled={!ok} onClick={save}>{editing ? "Save changes" : `Create ${icon} ${name.trim() || "group"}`}</button>
      {!ok && <p className="fine">Needs a name and at least 2 habits.</p>}
      {editing && (confirmDel
        ? <button className="danger" onClick={onDelete}>Yes, delete this group and its posts</button>
        : <button className="ghost" onClick={() => setConfirmDel(true)}>Delete group</button>)}
    </main>
  );
}

// ── Inside a group ───────────────────────────────────────────────────────────
function GroupApp({ group, posts, me, onBack, onEdit, onPost, onReact, onReset }) {
  const [tab, setTab] = useState("feed");
  const [msgs, setMsgs] = useState([]);
  const [lastSeen, setLastSeen] = useState(() => { try { return +localStorage.getItem(`ws:seen:${group.id}`) || 0; } catch { return 0; } });
  const stats = useMemo(() => computeStats(posts, group), [posts, group]);
  const feed = useMemo(() => [...posts].sort((a, b) => b.day - a.day || b.order - a.order), [posts]);
  const maxDay = posts.length ? Math.max(...posts.map((p) => p.day)) : 0;
  const members = useMemo(() => [...new Set([...posts.map((p) => p.name), ...msgs.map((m) => m.name), me])].filter(Boolean), [posts, msgs, me]);

  useEffect(() => subscribeMessages(group.id, setMsgs), [group.id]);
  useEffect(() => {
    if (tab !== "chat" || !msgs.length) return;
    const t = msgs[msgs.length - 1].ts; setLastSeen(t);
    try { localStorage.setItem(`ws:seen:${group.id}`, t); } catch {}
  }, [tab, msgs, group.id]);
  const unread = tab === "chat" ? 0 : msgs.filter((m) => m.ts > lastSeen && m.name !== me).length;
  const pinged = unread > 0 && msgs.some((m) => m.ts > lastSeen && m.mentions?.some((x) => x.toLowerCase() === me.toLowerCase()));

  return (
    <>
      <header className="top">
        <button className="back" onClick={onBack} aria-label="All groups">‹</button>
        <div className="ttl"><div className="eyebrow">{group.habits.length}-point challenge</div><h1><span>{group.icon}</span> {group.name}</h1></div>
        <div className="daypill">Day {maxDay || "–"}</div>
      </header>
      {tab === "feed" ? <FeedView feed={feed} stats={stats} group={group} react={onReact} goCheckin={() => setTab("checkin")} />
        : tab === "chat" ? <Chat group={group} me={me} members={members} messages={msgs} />
        : tab === "board" ? <BoardView stats={stats} group={group} onReset={onReset} onEdit={onEdit} />
        : <CheckinView group={group} me={me} maxDay={maxDay} onPost={(d, c) => { onPost(d, c); setTab("feed"); }} />}
      <nav className="tabs" aria-label="Sections">
        {[["feed", "📋", "Feed"], ["chat", "💬", "Chat"], ["board", "🏆", "Board"], ["checkin", "✅", "Check in"]].map(([k, e, l]) => (
          <button key={k} className={tab === k ? "on" : ""} onClick={() => setTab(k)} aria-current={tab === k}>
            <span>{e}{k === "chat" && unread > 0 && <i className={pinged ? "badge ping" : "badge"}>{unread > 99 ? "99+" : unread}</i>}</span>{l}
          </button>
        ))}
      </nav>
    </>
  );
}

function Sticker({ e, t }) { return <span className="sticker"><span>{e}</span>{t}</span>; }

function FeedView({ feed, stats, group, react, goCheckin }) {
  const n = group.habits.length;
  if (!feed.length) return <div className="empty">Nobody has posted in {group.name} yet.<br /><button className="cta inline" onClick={goCheckin}>Post day 1</button></div>;
  return (
    <main className="feed">
      {feed.map((p) => {
        const row = stats.rows.find((r) => r.name === p.name);
        const titles = stats.titles[p.name] || [];
        const isLatest = row && row.last.id === p.id;
        const pct = p.score / n;
        return (
          <article key={p.id} className={`post s${pct >= 0.75 ? "hi" : pct >= 0.45 ? "mid" : "lo"}`}>
            <div className="who">
              <div className="avatar" style={{ background: hue(p.name) }}>{p.name[0]}</div>
              <div className="name"><b>{p.name}</b><small>Day {p.day}{group.features.streaks && isLatest && row.streak >= 2 ? ` · 🔥 ${row.streak} in a row` : ""}</small></div>
              <div className="score"><b>{p.score}</b><small>/{n}</small></div>
            </div>
            {isLatest && titles.length > 0 && <div className="stickers">{titles.map((t) => <Sticker key={t.t} {...t} />)}</div>}
            <div className="grid" style={{ gridTemplateColumns: `repeat(${Math.min(n, 10)},1fr)` }}>
              {group.habits.map((h, i) => <span key={h.key} className={p.checks[i] ? "hab ok" : "hab miss"} title={h.label}>{h.emoji}</span>)}
            </div>
            {verdict(p, group) && <p className="verdict">{verdict(p, group)}</p>}
            {group.features.reactions && (
              <div className="reacts">
                {REACTIONS.map((e) => <button key={e} onClick={() => react(p.id, e)} className={p.reactions[e] ? "has" : ""}>{e}{p.reactions[e] ? <b>{p.reactions[e]}</b> : null}</button>)}
              </div>
            )}
          </article>
        );
      })}
    </main>
  );
}

function BoardView({ stats, group, onReset, onEdit }) {
  const { rows, titles } = stats;
  const order = [rows[1], rows[0], rows[2]].filter(Boolean);
  const F = group.features;
  return (
    <main className="board">
      {rows.length ? (
        <div className="podium">
          {order.map((r) => { const place = rows.indexOf(r); return (
            <div key={r.name} className={`step p${place}`}>
              <div className="avatar big" style={{ background: hue(r.name) }}>{r.name[0]}</div><b>{r.name}</b>
              <div className="pts">{r.total}<small>pts</small></div><div className="rank">{["🥇", "🥈", "🥉"][place]}</div>
            </div>); })}
        </div>
      ) : <div className="empty">The board fills in once someone posts.</div>}

      {rows.length > 0 && <>
        <h2>Everyone</h2>
        <ul className="table">
          {rows.map((r, i) => (
            <li key={r.name} className={F.sinner && i === rows.length - 1 && rows.length > 1 ? "sinner" : ""}>
              <span className="pos">{i + 1}</span>
              <div className="avatar" style={{ background: hue(r.name) }}>{r.name[0]}</div>
              <div className="meta"><b>{r.name}</b><small>{r.days} day{r.days > 1 ? "s" : ""} · avg {r.avg.toFixed(1)}{F.streaks ? ` · best run ${r.best}` : ""}</small></div>
              {F.streaks && <span className="streak">{r.streak >= 2 ? `🔥${r.streak}` : r.streak === 1 ? "🕯️" : "💤"}</span>}
              <span className="total">{r.total}</span>
            </li>
          ))}
        </ul>
        <h2>Hall of fame{F.sinner ? " & shame" : ""}</h2>
        <div className="hall">
          {Object.entries(titles).map(([name, ts]) => ts.map((t) => (
            <div key={name + t.t} className="award"><span className="ae">{t.e}</span><div><b>{t.t}</b><small>{name}</small></div></div>
          )))}
        </div>
      </>}

      <h2>This group</h2>
      <div className="rules">
        <div>{group.habits.map((h) => <span key={h.key} title={h.label}>{h.emoji}</span>)}</div>
        <small>Pass mark {group.pass}/{group.habits.length}{F.streaks ? " · streaks on" : ""}{F.sinner ? " · sinner on" : " · no shaming"}{F.roasts ? " · roasts on" : ""}</small>
        <div className="btns"><button className="ghost" onClick={onEdit}>Edit group</button><button className="ghost" onClick={onReset}>{group.id === "mums-10" ? "Reset demo" : "Clear posts"}</button></div>
      </div>
    </main>
  );
}

function CheckinView({ group, me, maxDay, onPost }) {
  const H = group.habits;
  const [checks, setChecks] = useState(H.map(() => false));
  const [day, setDay] = useState(maxDay + 1);
  const score = checks.filter(Boolean).length;
  const toggle = (i) => setChecks(checks.map((c, j) => (j === i ? !c : c)));
  return (
    <main className="checkin">
      <div className="row">
        <div className="posting">Posting as <b>{me || "Anon"}</b><small>change on the groups screen</small></div>
        <label>Day<span className="stepper"><button onClick={() => setDay(Math.max(1, day - 1))} aria-label="Previous day">–</button><b>{day}</b><button onClick={() => setDay(day + 1)} aria-label="Next day">+</button></span></label>
      </div>
      <div className="tiles">
        {H.map((h, i) => (
          <button key={h.key} className={checks[i] ? "tile on" : "tile"} onClick={() => toggle(i)} aria-pressed={checks[i]}>
            <span className="te">{h.emoji}</span><span className="tl">{h.label}</span><span className="tick">{checks[i] ? "✓" : ""}</span>
          </button>
        ))}
      </div>
      <div className="summary">
        <div className="bigscore"><b>{score}</b><small>/{H.length}</small></div>
        <p>{verdict({ checks, score }, group) || (score >= group.pass ? "Counts toward your streak ✅" : `Need ${group.pass} to keep the streak`)}</p>
      </div>
      <button className="cta" onClick={() => onPost(day, checks)}>Post Day {day} to {group.icon} {group.name}</button>
    </main>
  );
}

function hue(name) { let h = 0; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360; return `hsl(${h} 70% 55%)`; }

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@400;600;800&display=swap');
html,body{margin:0;background:#F1EBFF}
.app{--bg:#F1EBFF;--ink:#2A1E45;--card:#fff;--gold:#FFB800;--pink:#FF3D8A;--green:#22B573;--muted:#8A7FA8;--line:#E4DCF7;
  font-family:'Nunito',system-ui,sans-serif;color:var(--ink);background:var(--bg);min-height:100vh;max-width:520px;margin:0 auto;padding:0 0 84px;position:relative}
.app *{box-sizing:border-box}
.app h1,.app h2,.app .score,.app .bigscore,.app .pts,.app .total,.app .daypill,.app .cta,.app .preview b{font-family:'Fredoka',sans-serif}
.top{display:flex;align-items:center;gap:10px;padding:22px 18px 12px}
.top .ttl{flex:1;min-width:0}
.top.small{padding-bottom:4px}
.eyebrow{font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.top h1{margin:2px 0 0;font-size:26px;line-height:1.05;font-weight:700;overflow:hidden;text-overflow:ellipsis}
.top h1 span{color:var(--pink)}
.top h2{margin:0;font-size:24px;font-weight:600}
.daypill{background:var(--ink);color:#fff;border-radius:999px;padding:6px 14px;font-weight:600;flex:none}
.back{border:0;background:#fff;border:2px solid var(--line);border-radius:12px;font:inherit;font-weight:800;font-size:20px;line-height:1;padding:4px 12px;cursor:pointer;color:var(--ink)}
.empty{padding:40px 24px;text-align:center;color:var(--muted);font-weight:600}
.fine{color:var(--muted);font-size:12px;margin:16px 4px 8px}
.install{width:100%;margin-top:14px;background:#fff;border:2px solid var(--ink);color:var(--ink);border-radius:16px;padding:12px;font-family:inherit;font-weight:800;font-size:15px;cursor:pointer}
.ghost{background:none;border:1.5px solid var(--line);color:var(--muted);border-radius:999px;padding:6px 14px;font-weight:700;cursor:pointer;font-family:inherit}
.danger{width:100%;margin-top:10px;background:#FFE4EE;border:2px solid var(--pink);color:#B0104F;border-radius:14px;padding:12px;font-weight:800;font-family:inherit;cursor:pointer}
.cta{width:100%;background:var(--ink);color:#fff;border:0;border-radius:16px;padding:16px;font-size:19px;font-weight:600;cursor:pointer;box-shadow:0 6px 0 #5A4A7E;transition:transform .08s,box-shadow .08s}
.cta:active{transform:translateY(4px);box-shadow:0 2px 0 #5A4A7E}
.cta:disabled{opacity:.4;box-shadow:none;cursor:not-allowed}
.cta.inline{width:auto;margin-top:14px;padding:12px 22px;font-size:16px}
/* home */
.home{padding:0 14px}
.home .top{padding-left:4px;padding-right:4px}
.melabel{display:flex;align-items:center;gap:10px;font-size:12px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;margin:0 4px 14px}
.melabel input,.field input,.custom input{font:inherit;font-size:16px;font-weight:700;color:var(--ink);border:2px solid var(--line);border-radius:12px;padding:8px 12px;background:#fff;text-transform:none;letter-spacing:0;min-width:0}
.melabel input{flex:1}
.glist{display:flex;flex-direction:column;gap:10px}
.gcard{display:flex;align-items:center;gap:12px;background:var(--card);border:2px solid var(--line);border-radius:20px;padding:14px;text-align:left;font:inherit;color:var(--ink);cursor:pointer;transition:transform .1s}
.gcard:active{transform:scale(.98)}
.gcard.new{border-style:dashed;background:transparent}
.gicon{width:52px;height:52px;border-radius:16px;background:#F4F0FF;display:grid;place-items:center;font-size:30px;flex:none}
.gmeta{flex:1;display:flex;flex-direction:column;line-height:1.2;min-width:0}
.gmeta b{font-size:17px}
.gmeta small{color:var(--muted);font-weight:600;font-size:12px}
.gmeta .lead{color:var(--ink)}
.chev{font-size:26px;color:var(--muted)}
/* form */
.form{padding:0 14px}
.form .top{padding-left:0;padding-right:0}
.preview{display:flex;flex-direction:column;align-items:center;gap:4px;padding:14px;background:var(--card);border:2px solid var(--line);border-radius:20px;margin:12px 0 14px}
.preview .gicon{width:72px;height:72px;font-size:42px;border-radius:22px}
.preview b{font-size:22px;font-weight:600}
.preview small{color:var(--muted);font-weight:600;font-size:12px}
.field{display:flex;flex-direction:column;gap:6px;margin-bottom:18px;font-size:12px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
.field em{font-style:normal;text-transform:none;letter-spacing:0;font-weight:600}
.icons{display:grid;grid-template-columns:repeat(7,1fr);gap:6px}
.ic{aspect-ratio:1;border:2px solid var(--line);background:#fff;border-radius:12px;font-size:22px;cursor:pointer;padding:0}
.ic.on{border-color:var(--pink);background:#FFE4EE}
.ic.free{font-size:18px;text-align:center;padding:0}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.chip{border:2px solid var(--line);background:#fff;border-radius:999px;padding:6px 11px;font:inherit;font-size:13px;font-weight:800;text-transform:none;letter-spacing:0;color:var(--ink);cursor:pointer}
.chip.on{background:#E3F8EC;border-color:var(--green)}
.chip.custom{background:#FFF4CC;border-color:var(--gold)}
.chip:disabled{opacity:.6;cursor:default}
.custom{display:flex;gap:6px;margin-top:8px}
.custom input:first-child{width:56px;text-align:center}
.custom input:nth-child(2){flex:1}
.custom button{border:0;background:var(--ink);color:#fff;border-radius:12px;padding:0 14px;font:inherit;font-weight:800;cursor:pointer}
.custom button:disabled{opacity:.35}
.passrow{display:flex;align-items:center;gap:12px}
.passrow input{flex:1;accent-color:var(--pink)}
.passrow b{font-family:'Fredoka';font-size:20px;color:var(--ink);text-transform:none;letter-spacing:0}
.feats{list-style:none;margin:0;padding:0;background:var(--card);border:2px solid var(--line);border-radius:18px;overflow:hidden}
.feats li{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line);text-transform:none;letter-spacing:0}
.feats li:last-child{border:0}
.feats li div{display:flex;flex-direction:column;line-height:1.2}
.feats b{color:var(--ink);font-size:14px}.feats small{font-weight:600;font-size:12px}
.sw{width:46px;height:26px;border-radius:999px;border:0;background:#D9D0F0;position:relative;cursor:pointer;flex:none;padding:0}
.sw i{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:transform .15s}
.sw.on{background:var(--green)}.sw.on i{transform:translateX(20px)}
/* feed */
.feed{padding:0 14px;display:flex;flex-direction:column;gap:12px}
.post{background:var(--card);border-radius:20px;padding:14px 14px 10px;border:2px solid var(--line);position:relative}
.post.shi{border-color:#CFF3E0}.post.slo{border-color:#FFD2E2}
.who{display:flex;align-items:center;gap:10px}
.avatar{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;color:#fff;font-weight:800;font-family:'Fredoka';font-size:18px;flex:none}
.avatar.big{width:52px;height:52px;font-size:24px}
.name{flex:1;display:flex;flex-direction:column;line-height:1.15}
.name small{color:var(--muted);font-weight:600;font-size:12px}
.score{display:flex;align-items:baseline;gap:1px}
.score b{font-size:30px;font-weight:700}.score small{color:var(--muted);font-weight:600}
.shi .score b{color:var(--green)}.slo .score b{color:var(--pink)}
.stickers{display:flex;flex-wrap:wrap;gap:6px;margin:10px 0 0}
.sticker{display:inline-flex;align-items:center;gap:4px;background:#FFF4CC;border:1.5px dashed var(--gold);border-radius:999px;padding:3px 10px 3px 6px;font-size:12px;font-weight:800;transform:rotate(-1.5deg)}
.sticker:nth-child(even){transform:rotate(1.5deg);background:#FFE4EE;border-color:var(--pink)}
.grid{display:grid;gap:4px;margin:12px 0 8px}
.hab{display:grid;place-items:center;aspect-ratio:1;border-radius:10px;font-size:18px;background:#F4F0FF}
.hab.ok{background:#E3F8EC}
.hab.miss{filter:grayscale(1);opacity:.35;position:relative}
.hab.miss::after{content:"";position:absolute;inset:45% 15%;height:2.5px;background:var(--pink);transform:rotate(-30deg)}
.verdict{margin:0 0 8px;font-weight:600;font-size:14px}
.reacts{display:flex;gap:6px}
.reacts button{border:1.5px solid var(--line);background:#fff;border-radius:999px;padding:4px 10px;font-size:15px;cursor:pointer;display:flex;gap:4px;align-items:center;transition:transform .1s}
.reacts button:active{transform:scale(1.25)}
.reacts button.has{background:#F4F0FF;border-color:#C9B8FF}
.reacts button b{font-size:12px;font-family:'Nunito'}
/* board */
.board{padding:0 14px}
.board h2{font-size:18px;margin:22px 4px 8px;font-weight:600}
.podium{display:flex;align-items:flex-end;justify-content:center;gap:8px;margin-top:8px}
.step{flex:1;background:var(--card);border-radius:18px 18px 8px 8px;padding:14px 8px 10px;text-align:center;display:flex;flex-direction:column;align-items:center;gap:4px;border:2px solid var(--line)}
.step.p0{padding-bottom:30px;border-color:var(--gold);background:linear-gradient(#fff,#FFF6D6)}
.step.p2{padding-bottom:2px}
.pts{font-size:26px;font-weight:700;line-height:1}.pts small{font-size:11px;margin-left:2px;color:var(--muted)}
.rank{font-size:22px}
.table{list-style:none;margin:0;padding:0;background:var(--card);border-radius:18px;border:2px solid var(--line);overflow:hidden}
.table li{display:flex;align-items:center;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line)}
.table li:last-child{border-bottom:0}
.table li.sinner{background:#FFF0F5}
.pos{width:18px;text-align:center;font-weight:800;color:var(--muted)}
.meta{flex:1;display:flex;flex-direction:column;line-height:1.15}
.meta small{color:var(--muted);font-size:12px;font-weight:600}
.streak{font-weight:800;font-size:14px}
.total{font-size:22px;font-weight:700;min-width:34px;text-align:right}
.hall{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.award{display:flex;align-items:center;gap:8px;background:var(--card);border:2px solid var(--line);border-radius:14px;padding:8px 10px}
.award .ae{font-size:26px}
.award div{display:flex;flex-direction:column;line-height:1.15}
.award small{color:var(--muted);font-size:12px;font-weight:600}
.rules{background:var(--card);border:2px solid var(--line);border-radius:18px;padding:12px;display:flex;flex-direction:column;gap:8px}
.rules > div:first-child{font-size:22px;display:flex;flex-wrap:wrap;gap:4px}
.rules small{color:var(--muted);font-weight:600;font-size:12px}
.btns{display:flex;gap:8px}
/* check in */
.checkin{padding:0 14px}
.row{display:flex;gap:10px;margin-bottom:12px;align-items:flex-end}
.row label{display:flex;flex-direction:column;gap:4px;font-size:12px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
.posting{flex:1;display:flex;flex-direction:column;font-size:12px;font-weight:800;color:var(--muted);text-transform:uppercase;letter-spacing:.08em}
.posting b{color:var(--ink);font-size:18px;text-transform:none;letter-spacing:0}
.posting small{text-transform:none;letter-spacing:0;font-weight:600}
.stepper{display:inline-flex;align-items:center;border:2px solid var(--line);border-radius:12px;background:#fff;overflow:hidden}
.stepper button{border:0;background:none;font-size:20px;width:36px;height:40px;cursor:pointer;color:var(--ink)}
.stepper b{font-family:'Fredoka';font-size:18px;min-width:28px;text-align:center;color:var(--ink)}
.tiles{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.tile{position:relative;display:flex;align-items:center;gap:10px;padding:12px;border-radius:16px;border:2px solid var(--line);background:#fff;cursor:pointer;text-align:left;font:inherit;color:var(--ink);transition:transform .12s,background .12s}
.tile:active{transform:scale(.96)}
.tile.on{background:#E3F8EC;border-color:var(--green)}
.te{font-size:26px}.tl{font-weight:800;font-size:13px;line-height:1.1}
.tick{position:absolute;top:6px;right:8px;color:var(--green);font-weight:900}
.summary{display:flex;align-items:center;gap:14px;margin:18px 4px 12px}
.bigscore b{font-size:54px;font-weight:700;line-height:1}.bigscore small{color:var(--muted);font-weight:600}
.summary p{margin:0;font-weight:600}
/* tabs */
.tabs{position:fixed;bottom:0;left:50%;transform:translateX(-50%);width:100%;max-width:520px;display:flex;background:#fff;border-top:2px solid var(--line);padding:6px 8px calc(8px + env(safe-area-inset-bottom));z-index:10}
.tabs button{flex:1;border:0;background:none;font:inherit;font-weight:800;font-size:12px;color:var(--muted);display:flex;flex-direction:column;align-items:center;gap:2px;padding:6px;border-radius:12px;cursor:pointer}
.tabs button span{font-size:20px;position:relative}
.badge{position:absolute;top:-4px;right:-12px;background:var(--pink);color:#fff;font-style:normal;font-size:10px;font-weight:800;border-radius:999px;min-width:18px;height:18px;padding:0 5px;display:grid;place-items:center;font-family:'Nunito'}
.badge.ping{background:var(--gold);color:var(--ink)}
.tabs button.on{color:var(--ink);background:var(--bg)}
.app button:focus-visible,.app input:focus-visible{outline:3px solid var(--pink);outline-offset:2px}
/* confetti + toast */
.confetti{position:fixed;inset:0;pointer-events:none;z-index:50;overflow:hidden}
.confetti span{position:absolute;top:60%;animation:pop cubic-bezier(.2,.8,.3,1) forwards}
@keyframes pop{0%{transform:translate(0,0) rotate(0);opacity:1}100%{transform:translate(var(--dx),var(--dy)) rotate(var(--r));opacity:0}}
.toast{position:fixed;top:16px;left:50%;transform:translateX(-50%);background:var(--ink);color:#fff;padding:10px 18px;border-radius:999px;font-family:'Fredoka';font-size:16px;z-index:60;animation:drop .3s ease}
@keyframes drop{from{transform:translate(-50%,-20px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
@media (prefers-reduced-motion:reduce){.confetti{display:none}.toast,.tile,.cta,.reacts button,.sw i{transition:none;animation:none}}
`;
