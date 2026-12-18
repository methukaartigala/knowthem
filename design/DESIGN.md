# KnowThem — UI design spec

Source of truth for the app's look. Screenshots of every screen are in this folder
(`01-welcome.png` … `08-daily-question.png`, plus `c-*.png` component close-ups).
Figma file (for humans): https://www.figma.com/design/vRz1UIJCIX2PZuLxqHgMcI
Do NOT call the Figma MCP — the account's monthly limit is used up. Everything needed is here.

Style: warm & friendly, like a personal journal. Cream background, white cards with a
soft warm shadow, coral as the single strong accent, pastel tints for friends.
Mobile-first, designed at 390 × 844. Content padding 24px left/right, 56 top.

---

## 1. Color tokens

| Token | Hex | Use |
|---|---|---|
| `bg` | `#FBF6EF` | App background (cream) |
| `surface` | `#FFFFFF` | Cards, inputs, tab bar |
| `surface-warm` | `#F4EADF` | Progress tracks, segmented control bg, photo picker |
| `border` | `#EADFD3` | Input borders, outlined buttons, dividers |
| `ink` | `#2B2320` | Main text, icons |
| `ink-muted` | `#7A6A60` | Secondary text |
| `ink-faint` | `#A89A8F` | Placeholders, inactive tabs, chevrons |
| `on-primary` | `#FFFFFF` | Text/icons on coral |
| `primary` | `#E8735A` | Coral: primary buttons, progress fills, active tab, focus ring |
| `primary-dark` | `#C9573F` | Text links, text on `primary-soft` |
| `primary-soft` | `#FBE3DB` | Secondary button bg, icon badges, avatar tint |
| `sage` / `sage-soft` | `#5E8F6C` / `#E3EFE6` | "They told me", privacy notes, strength meter |
| `honey` / `honey-soft` | `#D99A2B` / `#FCEFD3` | Birthdays, warnings, "My guess" |
| `lavender` / `lavender-soft` | `#7C69C9` / `#ECE8FA` | "I saw it", avatar tint |

Avatar tints rotate through: honey, sage, coral (primary-soft + primary-dark), lavender —
pick by a stable hash of the friend id. Initials use the matching dark color.

Shadow ("card"): `0 6px 20px rgba(110, 69, 46, 0.08)`.

## 2. Radius & spacing

Radius: `sm` 10 (inputs, small cards) · `md` 16 (cards, buttons) · `lg` 24 (question card) · `pill` 999.
Spacing scale: 4, 8, 12, 16, 20, 24, 32.

## 3. Typography

Fonts: **Fraunces** (headings, serif) and **DM Sans** (everything else).
Self-host with `@fontsource/fraunces` and `@fontsource/dm-sans` — no Google Fonts CDN.

| Style | Font | Weight | Size / line-height | Letter-spacing |
|---|---|---|---|---|
| Display | Fraunces | 600 | 32 / 38 | -0.5px |
| Title | Fraunces | 600 | 24 / 30 | -0.3px |
| Heading | DM Sans | 700 | 17 / 24 | 0 |
| Body | DM Sans | 400 | 15 / 22 | 0 |
| Body Strong | DM Sans | 600 | 15 / 22 | 0 |
| Label | DM Sans | 600 | 13 / 18 | 0 |
| Caption | DM Sans | 500 | 12 / 16 | 0.2px |

## 4. Icons

Lucide (`lucide-react`), 24px, stroke 2, color `ink` unless stated.
Used: House, Sparkle, Plus, User, Search, Lock, ChevronLeft, ChevronRight, Cake, Camera,
ShieldCheck, Copy, Download, Heart, Eye, Calendar, X, Check.

## 5. Components

**Button** — full width (342 on mobile), height 52, radius 16, label Body Strong, centered, gap 10.
- Primary: bg `primary`, text `on-primary`.
- Secondary: bg `primary-soft`, text `primary-dark`.
- Ghost: transparent, 1.5px `border`, text `ink`.
- Google: bg `surface`, 1.5px `border`, Google "G" logo 20px + "Continue with Google", text `ink`.
- Pressed: darken 6%. Disabled: 45% opacity.

**Input** — vertical: Label (Label style, `ink`) · 8 gap · field (height 52, radius 10, bg `surface`,
1.5px `border`, padding 0 16, Body text `ink`, placeholder `ink-faint`) · 8 gap · optional helper
(Caption, `ink-muted`). Focus: border `primary`. Error: border + helper in `primary-dark`.

**Avatar** — circle, default 48px. Photo if present, else initials (Body Strong, ~size/2.8) on a tint.
Large variants: 96px with 4px white ring + card shadow (profile), 40px (question header).

**Chip** — pill, padding 6×12 (9×14 when tappable), Label text. Filled tint by meaning
(see color table). Unselected selectable chip: bg `surface`, 1.5px `border`, text `ink-muted`;
selected: bg `sage`, text white.

**Friend card** — white, radius 16, card shadow, padding 14, row with gap 14:
Avatar 48 · column (Name in Heading · row: progress track 6px tall `surface-warm` pill with
`primary` fill at the known %, then "82% known" Caption `ink-muted`) · ChevronRight in `ink-faint`.
List gap 10. Sorted by known % descending.

**Tab bar** — fixed bottom, 84 tall (incl. 20 safe-area bottom padding), bg `surface`,
1px top border `border`. 4 tabs evenly spaced: Friends (House), Today (Sparkle), Add (Plus),
Me (User). Icon 24 + Caption label, gap 4. Active: `primary`; inactive: `ink-faint`.

**Icon badge** — 56×56 radius 16 (or 88 circle on Unlock), bg `primary-soft`, icon `primary-dark`.

## 6. Screens (see PNGs)

1. **Welcome / sign-in** (`01`) — Hero 300 tall: 260px `primary-soft` circle with 4 overlapping
   avatars (white 4px rings, shadow, varied sizes 72–104) and a 52px coral heart badge in the
   middle. Display title "Know the people you love", Body muted intro. Bottom: Google button,
   then a `sage-soft` note with ShieldCheck: "Everything is encrypted on your device. We can't
   read it — not even Google."
2. **Choose passphrase** (`02`) — Back chevron + "Step 1 of 2" (Label muted). Lock icon badge,
   Title "Lock your vault", Body muted explanation. Input "Passphrase" with helper "A short
   sentence is easy to remember and hard to guess." Strength meter: 4 segments 6px tall
   (sage when met, `surface-warm` otherwise) + label ("Weak/Okay/Strong"). Input "Type it again".
   Primary "Continue" pinned to bottom. Enforce 12+ characters.
3. **Recovery key** (`03`) — "Step 2 of 2". Title "Save your recovery key", Body muted.
   White card: 12 numbered words in a 3-column grid (each: bg `bg`, radius 10, Caption number
   `ink-faint` + Label word) then Copy / Download buttons (Secondary style, small, side by side).
   `honey-soft` warning: store offline, don't screenshot to camera roll. Bottom: checkbox
   (24px, radius 7, coral when checked) "I've saved my recovery key" — Primary "Open my vault"
   stays disabled until checked.
4. **Unlock** (`04`) — Centered: 88px lock circle, Title "Welcome back, {first name}", Body muted
   "Enter your passphrase to unlock your people." Passphrase input, Primary "Unlock",
   text link "Use recovery key instead" (`primary-dark`). Footer: ShieldCheck + "Locks itself
   after 10 minutes idle" (Caption `ink-faint`).
5. **Friends / home** (`05`) — Header: Label muted greeting ("Good morning, {name}") over Title
   "Your people"; right: 44px white circular lock button (locks the vault now).
   Coral daily card (radius 16, padding 18): "TODAY" Caption in `primary-soft`, Heading white
   "5 questions about your friends", 5 progress dots (white = done) + "2 of 5 done", white 48px
   circle with coral chevron. Birthday strip (`honey-soft`, Cake icon, "Nethmi's birthday is in
   4 days", date in honey) — only when a birthday is within 14 days. Label muted
   "Ranked by how well you know them" + Search icon. Friend cards list. Tab bar.
   Empty state: friendly prompt + Primary "Add your first friend".
6. **Friend profile** (`06`) — Back + "Edit" link. Centered 96px avatar, Title name, Body muted
   "\"Nickname\" · friends since YEAR", chips (birthday in honey, how we met in sage).
   White card "How well you know {first name}" with big % in Title coral, and a 2-column grid of
   category bars (label Caption muted + 6px bar in category color). Segmented control
   (bg `surface-warm`, active segment white): Answers · Memories · Details. Answer cards: white,
   radius 10, padding 14 — question Caption muted + source chip right-aligned, answer Body Strong;
   answers older than 12 months add Caption `ink-faint` "Added N months ago · may be out of date".
   Sources: They told me = sage, I saw it = lavender, My guess = honey, Quiz = coral.
7. **Add friend** (`07`) — Top: X, centered Heading "New friend". 104px dashed circle photo
   picker (`surface-warm`, Camera icon), "Add a photo" link, Caption "Resized and encrypted on
   your phone". Inputs: Name, Nickname, Birthday, How you met (gap 16). Dashed "+ Add a field —
   e.g. "coffee order"" row. Primary "Save friend" pinned bottom.
8. **Daily question** (`08`) — Top: X, 5-segment progress bar (done = coral, current =
   `primary-soft`, rest = `surface-warm`), "3/5". "About" + friend avatar 40 + name.
   Question card (white, radius 24, padding 20×22, shadow): category chip, question in Title
   font, answer field (bg `bg`, coral 1.5px border when focused), "How do you know?" with
   selectable chips (They told me / I saw it / Just guessing), "Confidence" with 5 dots
   (coral = selected level). Bottom: Ghost "Skip" + Ghost "I don't know" side by side,
   Primary "Save answer".

## 7. Motion & feel
- Transitions 150–200ms ease-out; cards scale to 0.98 on press.
- Daily question: card slides left on save, next slides in.
- Respect `prefers-reduced-motion`.
- Dark mode: not designed yet — keep light only for now, but use tokens so it can be added.
