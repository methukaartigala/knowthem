# PROGRESS

**Status: Phase 1 code is complete. `lint`, `test` (44 tests) and `build` all pass.**
It has NOT been run against a real Firebase project or on a phone — see "Not verified" below.

## Environment notes
- `npm` isn't installed on this machine (only Node 22). I ran npm from a tarball unpacked in a scratch folder
  outside the repo, so nothing was installed globally. On your own machine just use normal `npm install`.
  (That npm version warns it wants Node >= 22.22.2; everything still worked.)
- The folder wasn't a git repo; I ran `git init` (branch `main`) with a repo-local identity "Claude Code".
  Commits carry the Co-Authored-By line. Nothing was pushed anywhere.
- No deploys, no Firebase console access, no global installs.

## Done (one commit per step)
1. Scaffold: Vite + React + strict TS + Tailwind + PWA + Vitest + ESLint. Missing/placeholder `VITE_FIREBASE_*`
   shows a "Firebase isn't set up yet" screen instead of crashing (`.env.example` has `REPLACE_ME` values).
2. `src/crypto/`: PBKDF2-SHA-256 (600k, 16-byte salt) → KEK; random 256-bit DEK wrapped by passphrase and by a
   recovery key (base32, 256-bit); AES-GCM records with fresh 12-byte IV; record id/type/version are bound as
   AAD so ciphertext can't be swapped between records. DEK is non-extractable once unwrapped.
   Tests: round trip, wrong passphrase, recovery unlock, tampering, swapped IV/id/type, IV uniqueness, etc.
3. Firebase layer (ciphertext in/out only), `firestore.rules` (users/** owner-only with shape/size checks,
   everything else denied), encrypted IndexedDB cache + offline outbox, sign-in / vault setup (recovery key
   shown once, must tick "I saved it") / unlock / recovery-key unlock (forces a new passphrase), auto-lock after
   10 min idle (configurable) and on `pagehide`, sign-out clears memory + local cache.
4. 300-question bank (`src/data/questions.json`; 6 sensitive ones, never asked in daily questions),
   daily picker (fewest answers first, spreads across friends/categories, stable for the day,
   skip = 7-day cooldown, "don't know" = 30-day cooldown).
5. UI: friend list (search; sort by name / next birthday / how well I know them), upcoming-birthdays panel,
   create/edit/delete friend with on-device photo resize (≤512px, <150 KB JPEG), custom fields, memories
   timeline, answers grouped by category with source + age + "may be out of date" (>12 months), "Still true",
   Today screen, Settings (theme, daily count, auto-lock), encrypted export/import, delete-everything
   (type DELETE; wipes Firestore + device), dev-only fake-data seeder (`src/dev/seed.ts`).
6. Lint rules: `no-console` everywhere; `crypto.subtle` only allowed inside `src/crypto/`.

## Not verified (needs you)
- Real Google sign-in, real Firestore reads/writes, and the "Firestore contains only ciphertext" check from
  Phase 1's *Done when* — I couldn't touch Firebase. Please do the §10 setup, then look at
  `users/{uid}/records` in the console: docs should only have `type, iv, ciphertext, updatedAt, version`.
- `firestore.rules` has not been run against the emulator. Review it before you deploy.
- Photo resize (needs a real canvas; jsdom has none) and layout on a phone.
- PWA install: I only added an SVG icon. Some phones want 192/512 PNG icons — add them to `public/`.
- Sync model is simple: last write wins, remote listing replaces the local cache after the outbox is flushed.
  Editing on two devices at once while one is offline can lose an edit. There is also a small race if you
  save something in the same moment the first sync after unlock is pulling.

## Decisions for you
1. **New record type `dailyLog`** (not in CLAUDE.md §5): remembers today's picked questions and skips /
   "don't know" so the list is stable and skipped questions don't come straight back. It's encrypted like
   everything else and uses a random id (ids are plaintext on the server, so no dates in them).
   Fine to keep, or do you want skips tracked differently?
2. **"How well I know them" in Phase 1 is coverage only** (categories with ≥1 answer out of 11, then answer
   count). Real accuracy needs quiz comparisons, which is Phase 2.
3. **Passphrase minimum is 10 characters** (my choice; CLAUDE.md doesn't say).
4. **Recovery-key unlock forces choosing a new passphrase** (otherwise the old, possibly forgotten one stays).
5. **Import** needs the passphrase (or recovery key) of the vault the file was exported from, then re-encrypts
   with the current key. Settings are not imported; same-id records are overwritten.
6. `firebase.json` has Firestore rules + Hosting (SPA rewrite). I did not create `.firebaserc`.
7. Quiz rules in `firestore.rules` are deliberately left for Phase 2.

## Next
Phase 2 (quiz links + knowledge score) — waiting for your go-ahead per CLAUDE.md §9.
