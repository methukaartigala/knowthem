# PROGRESS

## Environment notes
- `npm` is not installed on this machine (only node 22). I ran npm from a tarball kept outside the repo
  (no global installs). To work on this yourself, install Node with npm normally.
- Not a git repo originally; I ran `git init` (branch `main`) with a local-only identity "Claude Code".

## Done
- [x] Step 1: scaffold (Vite, React, strict TS, Tailwind, PWA, Vitest, ESLint), config-missing screen.
- [x] Step 2: src/crypto (PBKDF2 600k + AES-GCM, DEK wrap by passphrase and recovery key, record encryption with id/type bound as AAD) + unit tests.

## Left
See CLAUDE.md §6 Phase 1.

## Decisions needed from you
(none yet)
