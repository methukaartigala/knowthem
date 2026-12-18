<div align="center">

# KnowThem

**A private, end-to-end encrypted place to keep what you know about your friends, learn a little more each day, and find out how well you really know them.**

[![Live demo](https://img.shields.io/badge/live%20demo-knowthem--8638d.web.app-E8735A?style=for-the-badge)](https://knowthem-8638d.web.app)
[![License: MIT](https://img.shields.io/badge/license-MIT-5E8F6C?style=for-the-badge)](LICENSE)

<table>
  <tr>
    <td align="center"><img src="design/01-welcome.png" width="190" alt="Welcome screen"><br><sub>Welcome</sub></td>
    <td align="center"><img src="design/06-profile.png" width="190" alt="Friend profile"><br><sub>Friend profile</sub></td>
    <td align="center"><img src="design/07-add-friend.png" width="190" alt="Add a friend"><br><sub>Add a friend</sub></td>
    <td align="center"><img src="design/08-daily-question.png" width="190" alt="Daily question"><br><sub>Daily question</sub></td>
  </tr>
</table>

<sub>Screens from the design (<a href="design/DESIGN.md">design/DESIGN.md</a>). The quiz screens were built after the design was drawn, so they are not pictured.</sub>

</div>

## Live demo

**https://knowthem-8638d.web.app**

> **It is a demo: please don't store real personal data in it.** Sign-in is with Google, then you choose a passphrase that Google never sees. Everything you add is encrypted in your browser before it is saved, but this is a portfolio project, not a service with any guarantees.

To try the quiz feature, sign in, add a friend, open their profile and tap **Send a quiz**. Open the link in a private window to answer it as the friend, then press **Check for answers** in the first window.

## What it does

The core loop: write down what you know about your friends, get asked a few questions a day, send a friend a quiz so *they* tell you the truth, and see how often your guesses were right.

**Phase 1: encrypted profiles and daily questions**
- Google sign-in, then a separate passphrase and a recovery key; auto-lock when idle or when the tab closes
- Friends with a photo (resized and encrypted on the device), birthday, nickname, how you met and custom fields
- A memories timeline per friend
- Daily questions from a bank of 300 across 11 categories: it picks the friends and categories where you have the fewest answers, and remembers skips (asked again after 7 days) and "I don't know" (30 days)
- Answers grouped by category, each marked *They told me / I saw it / My guess* with how sure you were, and flagged "may be out of date" after 12 months
- Upcoming birthdays, search and sorting, encrypted backup and import, "delete everything"
- Installable PWA that works offline: changes are queued and synced when you're back online

**Phase 2: quiz links and the knowledge score**
- Build a quiz for a friend (5 to 20 questions, optionally including sensitive ones) and send them a link. They answer on their phone with no account
- Their answers are saved as *from their quiz* and set next to what you had guessed. Choice, yes/no and scale answers are marked automatically; free text is for you to judge
- Two scores per friend, deliberately not blended: **guess accuracy** (right 1, partly ½, wrong 0, weighted by how sure you were) and **categories covered**. A ranking page explains exactly how they're worked out
- Quizzes expire (default 14 days) and can be closed or deleted at any time

**Coming next: Phase 3, predictions.** Ask "how would they answer this?" and get a guess that is always labelled as a guess, with a confidence level and the facts it used. A consent sheet will show exactly which facts leave the device, and nothing is sent without it. It will be off by default, use Gemini through Firebase AI Logic, and never send the full name, photo or birthday. Later ideas: reminders, chat-export import, an on-device model.

## How your data is protected

The server only ever stores ciphertext.

1. **Signing in is not the key.** Google identifies you and syncs your data. The encryption key comes from a separate passphrase that never leaves your device.
2. **Passphrase to key.** Your passphrase goes through PBKDF2-SHA-256 (600,000 iterations, random 16-byte salt) to make a key-encryption key.
3. **One data key.** The app makes a random 256-bit data key and wraps it twice with AES-GCM: once with your passphrase key, once with a randomly generated **recovery key** shown to you a single time. Only the wrapped copies are stored.
4. **Every record is sealed.** Each friend, memory, answer and so on is JSON encrypted with AES-256-GCM and a fresh random 12-byte IV. The record's id, type and version are authenticated with it, so a ciphertext can't be quietly swapped for another. Firestore sees `{ type, iv, ciphertext, updatedAt, version }`. Sorting and searching happen after decryption, on the device.
5. **The key stays in memory.** The data key is a non-extractable Web Crypto key held only in memory while unlocked. It is never written to localStorage or IndexedDB, and the local cache holds ciphertext only.
6. **Only Web Crypto.** No custom primitives, and a lint rule stops anything outside `src/crypto/` from touching `crypto.subtle` or logging to the console.
7. **Quizzes.** Each quiz gets its own random 256-bit key. The share link is `https://…/q/{quizId}#{key}`. Browsers never send the part after `#` to a server, so the server stores an encrypted quiz it cannot read. The friend's answers are encrypted in their browser with that key and written once. The key is also kept inside your own encrypted vault so you can read the responses later.

**Firestore rules** ([`firestore.rules`](firestore.rules)) in short:
- Everything under `users/{uid}` is readable and writable only by that user, and every write is checked for shape and size. An unexpected plaintext field is rejected.
- A quiz can be read by id by anyone signed in, but only while it is open and unexpired. Only a real (not anonymous) account can create one, and the owner can only close it or change its expiry.
- A response can be created once, only while the quiz is open, under the friend's own anonymous id. Nobody can update one. Only the quiz owner can read or delete responses.
- Everything else is denied. These rules have 35 tests that run against the Firestore emulator, including the app's own repository code.

### Honest limits

This is a portfolio project. It has not had an independent security review, and it is not meant to protect against everyone.
- **Forget your passphrase and lose the recovery key, and your data is gone.** Nobody can reset it, by design.
- **Metadata is visible to the server:** record types and counts, sizes, timestamps, your Google account id, and for quizzes the expiry, when responses arrived and the anonymous id of each respondent.
- **Whoever has the full quiz link can read the quiz and answer it.** Links pass through chat apps and browser history, so send them only to the person they're for.
- **You are trusting the code you're served.** Like any web app, the JavaScript comes from the host each time you load it. This is a weaker guarantee than a locally installed app.
- **Google still sees that you use the app,** your account id and usage metadata, just not your content.
- **Sync is last write wins.** Editing the same thing on two devices while one is offline can lose an edit.
- **Testing so far** is automated (unit, component and emulator tests) plus manual runs in headless Chromium. It has not yet had a pass on a range of real phones.

## Tech stack

| | |
|---|---|
| App | React 19, TypeScript (strict), Vite 8, React Router, Zustand |
| Styling | Tailwind CSS 4 with design tokens; Fraunces and DM Sans self-hosted via Fontsource; Lucide icons |
| Offline | `vite-plugin-pwa` (service worker), IndexedDB via `idb` |
| Crypto | Web Crypto API only (AES-GCM, PBKDF2) |
| Backend | Firebase: Authentication (Google, plus anonymous for quiz takers), Cloud Firestore, Hosting. No Cloud Functions or Storage, so it runs on the free Spark plan |
| Tests | Vitest and Testing Library (117 tests), Firestore emulator rules tests (35 tests) |

There are no analytics, trackers or third-party scripts, and no requests to a font or icon CDN.

## Project structure

```
src/
  crypto/        key derivation, wrap/unwrap, record and quiz encryption (+ tests)
  firebase/      init, auth, Firestore repositories (ciphertext in and out only)
  store/         decrypted in-memory state, encrypted local cache, session
  features/
    vault/       sign-in, setup, unlock, recovery
    friends/     list, profile, edit, birthdays
    questions/   daily picker, answer forms
    memories/    memories timeline
    quiz/        builder, share sheet, public quiz page, import, results
    score/       knowledge score explainer and ranking
    settings/
  components/    shared UI: Button, Input, Chip, Avatar, FriendCard, TabBar
  lib/           scoring, comparison, dates, daily picker, backup
  data/          the 300-question bank
firestore.rules  security rules
rules-tests/     rules tests that run against the emulator
design/          design spec and screens
CLAUDE.md        the project spec the work follows
```

## Run it locally

You need Node 22 or newer (what it was built with) and a free Firebase project.

1. **Create a Firebase project** on the Spark plan.
2. **Enable sign-in providers:** Authentication → Sign-in method → turn on **Google** and **Anonymous** (anonymous is for people taking a quiz).
3. **Create a Firestore database** in production mode.
4. **Register a web app** (Project settings → Your apps) and copy its config.
5. Set up the project:
   ```bash
   git clone https://github.com/methukaartigala/knowthem.git
   cd knowthem
   npm install
   cp .env.example .env.local   # then fill in the values from step 4
   npx firebase-tools deploy --only firestore:rules --project <your-project-id>
   npm run dev
   ```
6. Open http://localhost:5173. `localhost` is already an authorised sign-in domain.

`.env.local` is git-ignored. The Firebase web config is not a secret (it ships to every browser; the security rules protect the data), but there is no reason to commit it. In development, Settings has a button that adds fake sample friends.

## Tests

```bash
npm run lint        # ESLint, including the crypto and no-console rules
npm test            # unit and component tests
npm run build       # type-check and production build
npm run test:rules  # Firestore rules against the emulator (needs Java 11+)
```

## Deploy

```bash
npm run build
npx firebase-tools deploy --only hosting,firestore:rules --project <your-project-id>
```

`firebase.json` rewrites every path to `index.html`, which is what makes `/q/{id}` quiz links work on a fresh load. If you host on your own domain, add it under Authentication → Settings → Authorized domains.

## Built with Claude Code

This project was built together with [Claude Code](https://claude.com/claude-code), Anthropic's coding agent. It worked from a written spec ([`CLAUDE.md`](CLAUDE.md)) and a design ([`design/DESIGN.md`](design/DESIGN.md)), one phase at a time, with tests and a commit at each step. Most of the code was written by Claude; the spec explains what it was asked to build and why.

## License

[MIT](LICENSE)
