# PROGRESS

**Status: Phase 1 code is complete and the crypto review is done. `lint`, `test` (61 tests) and `build` all pass.**
It has NOT been run against a real Firebase project or on a phone — see "Not verified" below.

## Environment notes
- The folder wasn't a git repo; I ran `git init` (branch `main`) with a repo-local identity "Claude Code".
  Nothing has been pushed anywhere.
- No deploys, no Firebase console access.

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
- Sync model is simple: last write wins, remote listing replaces the local cache after the outbox is flushed.
  Editing on two devices at once while one is offline can lose an edit. There is also a small race if you
  save something in the same moment the first sync after unlock is pulling.

## Decided (2026-12-18)
- Keep the `dailyLog` record type (encrypted, random id). Now documented in CLAUDE.md §5.
- "How well I know them" stays coverage-only until Phase 2.
- Minimum passphrase is 12 characters, counted as visible characters (so an emoji counts as one). Enforced in
  `src/crypto/vault.ts` (`createVault`, `rewrapWithNewPassphrase`) as well as in the UI. Not enforced on unlock.

## Crypto review against CLAUDE.md §3 (2026-12-18)
Already correct: PBKDF2-SHA-256 with 600k iterations and a 16-byte salt; a random 256-bit DEK wrapped with
AES-GCM by both the passphrase KEK and the recovery key; a fresh 12-byte IV per encryption; the stored record
shape; the DEK kept in memory only; idle and tab-close lock; `no-console`.

Fixed:
1. **Bug:** setting a new passphrase with a malformed recovery key threw a raw `Error` / `DataError` instead
   of "That recovery key is not correct". All recovery-key parsing now goes through one helper.
2. **Auto-lock on phones:** the idle lock used only a timer, and timers don't run while a phone has the tab
   suspended. It now checks wall-clock time when the tab becomes visible or focused again, so a tab left for an
   hour locks before anything is shown.
3. **Vault meta is validated before use** (salt length, iteration bounds, wrapped-key sizes). A damaged or
   hostile `vault/meta` with e.g. 10¹² iterations would otherwise freeze the device.
4. **Explicit Firestore writes:** `putRecord` / `setVaultMeta` copy out exactly the allowed fields instead of
   spreading the object, so a stray plaintext property can never be sent.
5. **Lint gap:** the `crypto.subtle` rule missed `const { subtle } = crypto` and `crypto['subtle']`. Both
   are now caught.
6. Hardening: `importAesKey` is always non-extractable (the option was removed); raw DEK and recovery-key bytes
   are zeroed after use; the passphrase and recovery wraps use separate AAD labels (defense-in-depth only,
   since the two wraps already use different keys).
   ⚠️ The AAD change means any vault created before this commit can't be unlocked. None should exist yet,
   since nothing has run against Firebase.

Tests now map one-to-one to §3's list (`describe('§3 …')` blocks in `src/crypto/crypto.test.ts`), plus:
production 600k path once, NFKC normalisation, tampered wrapped keys/salt/iterations, IV uniqueness across
records *and* wraps, per-vault salt, non-extractable keys, meta validation, passphrase policy; in
`session.test.tsx`: the DEK/raw key bytes never land in IndexedDB/localStorage/sessionStorage, nothing secret
or plaintext is passed to Firestore writes, and the suspended-tab auto-lock; in `repo.test.ts`: only the allowed
fields are written. I checked that the persistence and auto-lock tests fail when the code is deliberately broken.

Not covered by tests: Firebase's own SDK logging (it logs document paths, which contain only random ids).

## PWA icons
`public/icon-192.png`, `icon-512.png` and `icon-maskable-512.png` (full-bleed, for Android masks) match
`icon.svg`. They are in the manifest and precache, and 192 is also the `apple-touch-icon`.

## Next
Phase 2 (quiz links + knowledge score) — waiting for your go-ahead per CLAUDE.md §9.

## KnowThem restyle (2026-12-18)
- App renamed Circle → KnowThem (title, PWA manifest, package name, recovery-key and backup file names, messages).
  **Kept on purpose:** the `circle:` AAD strings in `src/crypto`, the `circle-cache` IndexedDB name and the
  `app: 'circle'` marker in backup files. These are format identifiers: changing them would make existing
  encrypted records, unsynced local changes and older backups unreadable.
- UI follows `design/DESIGN.md` and the screen PNGs in `design/`. Tokens, radii, spacing and text styles are in
  the `@theme` block of `src/index.css`. Fonts are self-hosted via @fontsource (DM Sans, Fraunces). Icons come from lucide-react.
- Shared components: `components/ui.tsx` (Button, Field/Input, Chip/ChoiceChip, Card, Notice, Segmented, TopBar,
  BottomActions…), `components/Avatar.tsx`, `FriendCard.tsx`, `TabBar.tsx`.
- Where the build differs from the design:
  - The recovery key is the real base32 key, shown as 13 numbered 4-character groups, not 12 words.
  - "Friends since YEAR" became "added MONTH YEAR", because we don't store when a friendship began.
  - Profile bars show the 4 categories with the most answers.
  - The theme picker was removed from Settings because the design is light-only for now. The stored `theme` setting is untouched.
