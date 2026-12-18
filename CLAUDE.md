# CLAUDE.md — Project spec for "KnowThem"

This file is the source of truth for this project. Read it fully before making changes.
When a task conflicts with this file, stop and ask instead of guessing.

---

## 1. What we are building

A private, encrypted web app for keeping what I know about my friends, learning more
about them over time, and checking how well I really know them.

Core loop:
1. I create a profile for each friend (name, photo, birthday, custom fields, memories).
2. The app asks me a few questions a day about each friend and stores my answers.
3. I can send a friend a quiz link; their answers become the "truth" for those questions.
4. Later, the app predicts how a friend would answer a new question, using what it knows.
5. Every guess that gets confirmed or corrected feeds a "How well I know them" score,
   which is how friends are ranked.

### Non-negotiable principles
- **Everything personal is encrypted on the device before it leaves the device.**
  The server (Firebase) only ever stores ciphertext. No plaintext names, answers, notes,
  photos or quiz responses in Firestore, logs, analytics or error reports.
- **Sign-in is not encryption.** Google sign-in identifies the user and syncs data.
  The encryption key comes from a separate passphrase that Google never sees.
- **Guesses are labelled as guesses.** Predictions always show confidence and the facts
  they were based on. Never present a prediction as something the friend said.
- **Friend data the friend gave via a quiz is marked as such**, and sensitive categories
  (health, religion, sexuality, politics, finances) are only stored if the friend
  supplied them through a quiz.
- **No impersonation.** The app never writes messages "as" a friend or in their voice.

---

## 2. Tech stack

| Layer | Choice | Notes |
|---|---|---|
| Frontend | Vite + React + TypeScript (strict) | Single-page app |
| Styling | Tailwind CSS | Mobile-first, dark + light |
| PWA | vite-plugin-pwa | Installable on phone, works offline |
| Local storage | IndexedDB via `idb` | Encrypted records cached locally |
| Crypto | Web Crypto API (AES-GCM, PBKDF2) | No custom crypto primitives |
| Auth | Firebase Authentication — Google provider | Anonymous auth for quiz takers |
| Sync DB | Cloud Firestore | Stores ciphertext only |
| AI (Phase 3) | Gemini via Firebase AI Logic | API key never shipped in client code |
| Hosting | Firebase Hosting | Free Spark plan is enough for Phases 1–2 |
| Tests | Vitest + Testing Library; Playwright for e2e | Crypto must have unit tests |

Stay on the free Firebase **Spark** plan as long as possible. Do **not** use Cloud
Storage for Firebase or Cloud Functions without asking first (they may need the paid
Blaze plan). Photos are stored as small encrypted blobs inside Firestore instead (see §5).

---

## 3. Encryption design

### Keys
- On first setup the app generates a random 256-bit **data key (DEK)**.
- The user chooses a **passphrase**. Derive a key-encryption key (KEK) with
  PBKDF2-SHA-256, 600,000 iterations, 16-byte random salt.
- The DEK is wrapped (AES-GCM) with the KEK and stored in Firestore at
  `users/{uid}/vault/meta` together with the salt and iteration count.
- The app also generates a **recovery key** (random, shown once as a 24-word or
  base32 string the user must save). The DEK is wrapped a second time with it.
- Forgotten passphrase + lost recovery key = data is unrecoverable. The UI must say this
  plainly during setup and require the user to confirm they saved the recovery key.

### Records
- Every record is serialised to JSON, encrypted with the DEK using AES-GCM with a fresh
  random 12-byte IV, and stored as `{ id, type, iv, ciphertext, updatedAt, version }`.
- `type` and timestamps are the only plaintext metadata. Do not add plaintext fields
  (e.g. friend names for sorting) — sort and search after decrypting on the device.
- The DEK lives only in memory while unlocked. Auto-lock after 10 minutes idle and on
  tab close. Never write the raw DEK to localStorage or IndexedDB.

### Code rules
- All crypto lives in `src/crypto/`. Nothing outside that folder calls `crypto.subtle`.
- Never `console.log` decrypted data. Add an ESLint rule or review check for this.
- Unit tests must cover: round-trip encrypt/decrypt, wrong passphrase fails,
  recovery-key unlock works, tampered ciphertext fails, IVs are never reused.

---

## 4. Authentication

- **Owner sign-in:** Firebase Auth with Google. After sign-in:
  - New user → vault setup (choose passphrase, save recovery key).
  - Returning user → unlock screen (enter passphrase).
- **Quiz takers (friends):** Firebase anonymous auth, created silently when they open a
  quiz link. They never need a Google account.
- Sign-out clears the in-memory DEK and the local IndexedDB cache.

---

## 5. Data model (all `payload` fields are encrypted)

```
users/{uid}
  vault/meta            -> { salt, iterations, wrappedDekPass, wrappedDekRecovery }
  records/{recordId}    -> { type, iv, ciphertext, updatedAt, version }

quizzes/{quizId}        -> { ownerUid, iv, ciphertext, createdAt, expiresAt, open }
quizzes/{quizId}/responses/{responseId}
                        -> { iv, ciphertext, createdAt }   (write-once by anon user)
```

Decrypted record types:

- **Friend** — `id, name, photo (base64 JPEG, resized to max 512px, < 150 KB),
  birthday, nickname, howWeMet, customFields: {label, value}[], createdAt`
- **Memory** — `id, friendId, date, title, note, tags[]`
- **Answer** — `id, friendId, questionId, value, source, confidence, recordedAt,
  lastConfirmedAt`
  - `source`: `"they_told_me" | "i_observed" | "my_guess" | "quiz"`
  - `confidence`: 1–5 (set by me; quiz answers are always 5)
- **Prediction** (Phase 3) — `id, friendId, questionText, predictedAnswer,
  confidence, factsUsed: answerId[], createdAt, outcome: "right" | "partly" | "wrong" | null`
- **Settings** — `aiProvider, dailyQuestionCount, autoLockMinutes, theme`
- **DailyLog** — `id, date, planned: {friendId, questionId}[],
  entries: {friendId, questionId, result}[]`
  - One per day. `planned` keeps the day's questions stable when the app is reopened.
  - `result`: `"answered" | "skipped" | "dont_know"`. Skipped questions aren't asked again
    for 7 days; "don't know" ones for 30 days.
  - `id` is a random UUID, never the date: record ids are plaintext in Firestore.

- **Quiz** (Phase 2) — `id (= Firestore quiz id), friendId, questionIds[], key (quiz key, base64url),
  createdAt, expiresAt, closed, importedResponseIds[], checkedAfterEnd?`
  - Lives only in the encrypted vault: it is the one place the quiz key is stored.
- **Comparison** (Phase 2) — `id, friendId, questionId, quizId, quizAnswerId, myValue, mySource,
  myConfidence, theirValue, outcome: "right" | "partly" | "wrong" | null, auto, createdAt`
  - My earlier answer set against the friend's quiz answer. `outcome: null` = waiting for me to mark
    (free text). `auto: true` when the app decided it (choice, yes/no, scale).

### Question bank
- Stored as plain JSON in `src/data/questions.json` (questions themselves aren't private).
- Fields: `id, text, category, answerType ("short_text" | "choice" | "scale" | "yes_no"),
  options?, sensitive: boolean`.
- Categories: favourites, food, habits, history, family, opinions, values, hypotheticals,
  "what would they do", pet peeves, dreams/goals.
- Start with ~300 questions; `sensitive: true` questions are only asked via quizzes.

---

## 6. Features by phase

Build one phase at a time. Each phase ends with working, tested code and a git commit.

### Phase 1 — Encrypted profiles + daily questions (no AI)
- Google sign-in, vault setup, unlock screen, recovery-key unlock, auto-lock.
- Friend list (search, sort by name / birthday / "how well I know them").
- Create / edit / delete friend with photo (resize + encrypt on device).
- Custom fields on a friend.
- Memories timeline per friend.
- **Daily questions:** each day show N questions (default 5), picking friends and
  categories where I have the fewest answers. Allow "skip" and "don't know".
- Answer view per friend, grouped by category, showing source and age of each answer.
  Answers older than 12 months are marked "may be out of date".
- Upcoming birthdays panel.
- Encrypted export (single file) and import.
- Delete-everything button (wipes Firestore records and local cache after confirmation).

**Done when:** I can create friends, answer daily questions on my phone, lock/unlock,
and Firestore contains only ciphertext (verify by inspecting it in the console).

### Phase 2 — Quiz links + "How well I know them" score
- Create a quiz for a friend: pick 5–20 questions (can include sensitive ones).
- Generate a random 256-bit **quiz key**. Encrypt the quiz with it. The share link is
  `https://<app>/q/{quizId}#{quizKeyBase64url}` — the key is in the URL fragment, which
  browsers never send to the server. Store the quiz key inside my encrypted vault.
- Quiz page (no Google sign-in needed): explains who is asking and what happens to the
  answers, friend answers, answers are encrypted with the quiz key and written once.
- When I open the app, new responses are decrypted and turned into `source: "quiz"` answers.
- Compare my earlier answers/guesses with theirs → per-question right/partly/wrong.
  Free-text comparisons: I mark them myself (no AI in this phase).
- **Knowledge score per friend** = weighted accuracy of my guesses that have been checked,
  plus a coverage component (how many categories have answers). Show both numbers,
  not just one blended score, and explain how it was calculated.
- Friend ranking page sorted by knowledge score, with the explanation visible.
- Quiz expiry (default 14 days) and a "close quiz" button.

**Done when:** a friend can complete a quiz on their phone without an account, and I
see their answers and my updated score — while Firestore still holds only ciphertext.

### Phase 3 — Predictions
- "Ask about a friend": I type a question; the app predicts the friend's answer.
- Pipeline:
  1. Pick relevant facts on the device: keyword/category match against the friend's
     answers and memories (embeddings later if needed). Cap at ~30 facts.
  2. Show a **consent sheet** listing exactly which facts will be sent to the AI.
     I can untick any before sending. Nothing is sent without this step.
  3. Send to Gemini via Firebase AI Logic with the prompt template below.
  4. Display: predicted answer, confidence (low/medium/high), facts used, and a short
     "why". Save as a Prediction record.
- Later I can mark a prediction right/partly/wrong; this feeds the knowledge score
  and a separate "prediction accuracy" stat.
- **AI provider setting** (in Settings):
  - `off` (default)
  - `gemini_free` — shows a clear warning that free-tier inputs may be used by Google to
    improve its products and may be read by human reviewers. Recommended only for testing
    with fake data.
  - `gemini_paid` — same pipeline, project linked to billing.
  - `on_device` — placeholder for a browser/on-device model later.
- Send friend first name only as "the friend" — never the full name, photo or birthday.

Prompt template:
```
You are helping a user guess how their friend might answer a question.
Use ONLY the facts below. If they are not enough, say so and give a low-confidence guess.
Do not invent facts. Do not write in the friend's voice.

Facts about the friend:
{numbered facts, each with source and date}

Question: {question}

Reply as JSON: {"answer": string, "confidence": "low"|"medium"|"high",
"factsUsed": number[], "reasoning": string (max 2 sentences)}
```

**Done when:** predictions work end-to-end with the consent sheet, and turning the
provider `off` removes every AI call from the app.

### Phase 4 — Later
- Reminders (birthdays, "haven't checked in with X for a while") via PWA notifications.
- Chat import (WhatsApp / Telegram / Instagram exports) as an extra fact source.
- On-device model option.
- Friend-facing view: a friend can see and delete what they submitted via quizzes.

---

## 7. Project structure

```
src/
  crypto/        key derivation, wrap/unwrap, encrypt/decrypt records, tests
  firebase/      init, auth, firestore repositories (ciphertext in/out only)
  store/         decrypted in-memory state (Zustand or React context)
  features/
    vault/       setup, unlock, recovery
    friends/     list, profile, edit, photo
    questions/   daily picker, answer forms
    memories/
    quiz/        create, share, take (public route), import responses
    score/       knowledge score + ranking
    predict/     fact selection, consent sheet, AI call (Phase 3)
    settings/
  data/questions.json
  components/    shared UI
firestore.rules
```

---

## 8. Firestore security rules (summary — implement in `firestore.rules`)

- `users/{uid}/**`: read/write only if `request.auth.uid == uid`.
- `quizzes/{quizId}`: owner can create/update/delete; anyone signed in (including
  anonymous) can read a single doc by id if `open == true` and not expired.
- `quizzes/{quizId}/responses/{id}`: anyone signed in can **create** once if the quiz is
  open; only the quiz owner can read or delete; no updates.
- Validate field shapes and sizes (e.g. ciphertext < 900 KB) in rules.

---

## 9. Working rules for Claude Code

- Work on one phase (or one feature within a phase) per session. Confirm the plan
  before writing large amounts of code.
- Commit after each working step with a clear message.
- Run `npm run lint`, `npm run test` and `npm run build` before saying a task is done.
- Never add analytics, tracking, or third-party scripts.
- Never put API keys or secrets in client code or in git. Use `.env.local` (gitignored)
  for Firebase config, and Firebase App Check for AI Logic.
- Never weaken the encryption rules in §3 to make a feature easier. If a feature seems
  to need plaintext on the server, stop and ask.
- Keep UI text plain and friendly. Mobile layout first.
- Use fake test data only (`src/dev/seed.ts`); never commit real friend data.

---

## 10. Setup checklist (for me, before Phase 1)

1. Create a Firebase project (Spark plan). Enable Authentication → Google and Anonymous.
2. Create a Firestore database (production mode) and deploy `firestore.rules`.
3. Register a web app and copy the config into `.env.local`.
4. `npm create vite@latest` → React + TypeScript, then add Tailwind, idb, firebase,
   vite-plugin-pwa, vitest.
5. For Phase 3: enable Firebase AI Logic with the Gemini Developer API and set up App Check.
