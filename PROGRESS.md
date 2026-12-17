# PROGRESS

## Environment notes
- `npm` is not installed on this machine (only node 22). I ran npm from a tarball kept outside the repo
  (no global installs). To work on this yourself, install Node with npm normally.
- Not a git repo originally; I ran `git init` (branch `main`) with a local-only identity "Claude Code".

## Done
- [x] Step 1: scaffold (Vite, React, strict TS, Tailwind, PWA, Vitest, ESLint), config-missing screen.
- [x] Step 2: src/crypto (PBKDF2 600k + AES-GCM, DEK wrap by passphrase and recovery key, record encryption with id/type bound as AAD) + unit tests.
- [x] Step 3: Firebase layer (auth/repo), firestore.rules (users only; quiz rules come in Phase 2), encrypted IndexedDB cache + outbox, session/data stores, sign-in / vault setup / unlock / recovery-key screens, 10-min auto-lock (+ lock on pagehide).
- [x] Step 4: 300-question bank (6 flagged sensitive, never asked directly), date/birthday helpers, daily-question picker (fewest answers first, skip/don't-know cooldowns, stable per day), coverage helper, photo resize helper. All unit-tested.

## Left
See CLAUDE.md §6 Phase 1.

## Decisions needed from you
(none yet)
