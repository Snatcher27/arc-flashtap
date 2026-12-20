# FlashTap reskin: professional look, motion, light/dark mode

Date: 2026-12-20 · Owner approved in chat ("Haa ispe kaam kardo aur ek dark mode/light mode wala feature bhi add kardo").

## Intent
The yellow-on-black look feels odd to the owner. Judges should see a real fintech product (Stripe / Circle-like
trust), with tasteful motion, on 12-31. Rehearsals start 12-29, so this lands and is tested on production by 12-27.

## Goals
- New palette: deep navy dark theme and a clean light theme, Circle-like blue accent (`#3B82F6` → indigo gradient),
  green for success. One set of semantic colour tokens drives every screen.
- Theme toggle (sun/moon) in the app header and on the landing header. Default follows the phone's system setting;
  the choice is remembered (`localStorage` `flashtap:theme`). No flash of the wrong theme on load.
- Motion (CSS only, no new library): landing hero (two phones, waves, coin moving across), fade/slide-in on screen
  change, count-up balance, chirp waves, Paid checkmark that draws itself plus a light burst. All off under
  `prefers-reduced-motion`.
- Wallet popup (RainbowKit) follows the theme and the blue accent.

## Non-goals
- No change to flows, screens, copy, logic or payments. No new screens.
- No new npm dependency for motion.

## Anti-goals
- Anything that breaks a flow the owner already tested on a phone (passkey, Gateway pay, merchant, invoice, receipt).
- Low contrast in light mode (text must stay readable outdoors on a phone).

## Constraints
- Next 15 / Tailwind 4 `@theme` tokens; plain JS. Lint rules (no setState in effects, no ref reads in render).
- QR codes keep a white background in both themes. Receipt print stays white.
- The spec line "yellow accent #FACC15" (v3 Global Constraints) is replaced by this doc.

## Approaches
1. **Semantic CSS variables + Tailwind tokens (picked).** `:root` (dark) and `[data-theme=light]` define
   `--ink, --panel, --field, --line, --fg, --muted, --subtle, --accent, --accent-fg`; Tailwind classes become
   `bg-ink text-fg text-muted …`. One mechanical pass over the hard-coded `zinc/white/black/yellow` classes.
   Cheap to theme, one source of truth.
2. Tailwind `dark:` variants on every class: doubles every colour class (~175 places), easy to miss one. Rejected.
3. Swap colours only, no light mode: what was first proposed; the owner asked for light mode too. Rejected.

## Builder's calls
Exact light palette values, gradient angles, animation timings, toggle placement details, and the hero animation
composition, within the goals above.
