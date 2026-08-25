# Winners & Sinners

Daily habit points challenge for a friend group. Shared live feed, leaderboard, streaks,
sinner of the day, confetti — plus a group chat with photos, GIFs, @mentions and reactions.
Installable as an app from the browser (PWA).

Stack: React + Vite · Firebase Hosting · Firestore (live sync + offline cache) · Firebase Storage (chat photos) · Tenor (GIFs) · vite-plugin-pwa

## Deploy in ~10 minutes

**1. Firebase project**
- https://console.firebase.google.com → Add project (Analytics off is fine)
- Build → **Firestore Database** → Create database → Start in *production* mode → pick `australia-southeast1`
- Build → **Storage** → Get started → production mode (same region). This holds chat photos.
- Optional: a free **Tenor API key** for GIF search — https://developers.google.com/tenor/guides/quickstart → put it in `.env` as `VITE_TENOR_KEY`
- Project settings → Your apps → **Add app → Web** → register → copy the `firebaseConfig` values

**2. Local setup**
```bash
npm install
cp .env.example .env        # paste the firebaseConfig values in
npm install -g firebase-tools
firebase login
```
Put your project id in `.firebaserc` (or run `firebase use --add`).

**3. Ship it**
```bash
firebase deploy --only firestore:rules,storage   # once
npm run deploy                           # build + hosting deploy
```
You get `https://<project-id>.web.app`. Share that link in the WhatsApp group.

**4. Install as an app**
- Android / Chrome: the home screen shows an **Add to home screen** button (or browser menu → Install app)
- iPhone / Safari: Share → **Add to Home Screen**

## Auto-deploy from GitHub (optional)
Push to `main` deploys via `.github/workflows/deploy.yml`.
Add repo secrets: the six `VITE_FIREBASE_*` values, plus `FIREBASE_SERVICE_ACCOUNT`
(Firebase console → Project settings → Service accounts → Generate new private key, paste the JSON).

## Chat
Each group has its own chat tab (unread badge on the tab; gold when you're @mentioned).
- Text with **@mentions** — type `@` to get a picker of group members; mentioned messages are highlighted for that person
- **Photos** — resized on the phone to ≤1280 px JPEG before upload, so a 10 MB photo becomes ~200 KB
- **GIFs** via Tenor search (button only appears when `VITE_TENOR_KEY` is set)
- **Emoji picker** and **reactions** — tap ＋ under a message (or double-tap it) for quick reactions
- **Check-in cards** — when someone posts their daily score, a card drops into the chat automatically
- Messages: `groups/{groupId}/messages` in Firestore (last 200 loaded). Photos: `chat/{groupId}/` in Storage

## Notes
- No login. Anyone with the link can read and post — fine for a friend group, not for the public internet.
  `firestore.rules` only enforces document shape and size caps; `storage.rules` allows images under 3 MB. Messages can't be deleted from the app (no auth) — delete in the Firebase console if needed. If someone leaks the link,
  the cheapest fix is a shared passcode check in `store.js` or Firebase Anonymous Auth + rules.
- Data model: one Firestore doc per key in the `kv` collection — `squad:groups:v2` (all groups) and
  `squad:posts:v2:<groupId>` (that group's posts). A group of 10 people posting daily for a year is ~300 KB, so
  you're fine; if a group ever nears the cap, archive old posts into a second key.
- Your display name is saved on the device (`localStorage`), everything else lives in Firestore.
- Edit the habit library, icons, roasts and shame titles at the top of `src/App.jsx`.
- Free tier: Hosting 10 GB/month, Firestore 50k reads/day, Storage 5 GB — far beyond a friend group. Note: new Firebase projects may require the Blaze (pay-as-you-go) plan to enable Storage; it stays free within the same limits.

## Dev
```bash
npm run dev
```
