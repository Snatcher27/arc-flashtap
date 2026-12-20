# FlashTap Reskin Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the yellow/black look with a professional navy/blue design, add a remembered light/dark toggle, and add CSS-only motion, without changing any flow.

**Architecture:** Colours become semantic CSS variables (`:root` = dark, `[data-theme="light"]` = light) exposed as Tailwind 4 `@theme` tokens; every hard-coded `zinc/white/black/yellow/amber` class is swapped for a token. A tiny inline script in `<head>` sets `data-theme` before paint; a `useTheme` store (useSyncExternalStore) drives the toggle and the RainbowKit theme. Motion is plain CSS keyframes plus two small components (count-up number, self-drawing check).

**Tech Stack:** Next 15 App Router, React 18, Tailwind 4, RainbowKit 2, Vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-20-flashtap-reskin-design.md`

## Global Constraints
- No change to flows, screens, copy, logic or payments. No new npm dependency.
- Accent `#3B82F6` with an indigo (`#6366F1`) gradient; success stays green.
- Theme key `localStorage` `flashtap:theme`, values `"dark" | "light"`; default follows `prefers-color-scheme`. No flash of the wrong theme.
- All motion disabled under `prefers-reduced-motion: reduce`.
- QR codes keep a white background in both themes; receipt print stays white.
- Lint: no setState directly in effects, no ref reads in render. Plain JS. Branch `claude/flashtap-v2`; tested work fast-forwards to `main` (production).

## Review Focus
1. Hydration: the server does not know the theme. The toggle icon and RainbowKit theme must not cause a hydration mismatch or a flash (server snapshot = "dark"; `<html suppressHydrationWarning>`). Task 1 headless check loads with a stored "light" and reads `data-theme` before hydration.
2. Light-mode contrast: muted text on white must stay readable (muted ≥ 4.5:1 against panel). Task 1 test asserts the contrast ratio of the token pairs.
3. A hard-coded colour class missed in the token pass makes one card unreadable in light mode. Task 2 adds a test that scans `app/` and `components/` for forbidden classes.
4. Reduced motion: count-up must show the final value immediately and the check must be fully drawn. Task 3 tests `countUpValue` at t≥1 and the CSS guard.
5. Flows break visually (buttons hidden, overlay unreadable) on Paid, Pay confirm, invoice, receipt print. Task 4 reruns the existing headless flow scripts in both themes.

---

### Task 1: Theme tokens, toggle, no-flash script

**Files:**
- Create: `lib/theme.js`, `lib/theme.test.js`, `components/ThemeToggle.jsx`
- Modify: `app/globals.css`, `app/layout.js`, `app/providers.js`, `components/AppHeader.jsx`, `app/page.js` (landing header)

**Interfaces:**
- Produces: `THEME_KEY = "flashtap:theme"`; `resolveTheme(stored: string|null, systemDark: boolean) -> "dark"|"light"`; `nextTheme(t) -> "dark"|"light"`; `THEME_SCRIPT: string` (inline head script); `TOKENS = { dark: {...}, light: {...} }` (hex values per token); `contrast(hexA, hexB) -> number`; hook `useTheme() -> { theme, toggle }` in `lib/theme.js` (client part guarded by `typeof window`).
- Tokens (both themes): `ink, panel, field, line, fg, muted, subtle, accent, accent-2, accent-fg, success, warn` (warn: `#FBBF24` dark, `#B45309` light; test `contrast(warn, panel) >= 4.5`).

- [ ] **Step 1: Failing tests** in `lib/theme.test.js`:
  - `resolveTheme("light", true) === "light"`, `resolveTheme(null, true) === "dark"`, `resolveTheme(null, false) === "light"`, `resolveTheme("garbage", false) === "light"`.
  - `nextTheme("dark") === "light"` and back.
  - for each theme: `contrast(fg, panel) >= 7`, `contrast(muted, panel) >= 4.5`, `contrast(subtle, panel) >= 3`, `contrast(accent-fg, accent) >= 4.5`.
  - `THEME_SCRIPT` contains `flashtap:theme` and `prefers-color-scheme`.
- [ ] **Step 2:** `npx vitest run lib/theme.test.js` → FAIL (module missing).
- [ ] **Step 3:** Implement `lib/theme.js`. `contrast` = WCAG relative-luminance ratio. Dark: ink `#0B1120`, panel `#111A2E`, field `#0A1222`, line `#1E2A44`, fg `#F1F5F9`, muted `#94A3B8`, subtle `#64748B`, accent `#3B82F6`, accent-2 `#6366F1`, accent-fg `#FFFFFF`, success `#10B981`. Light: ink `#F6F8FC`, panel `#FFFFFF`, field `#F1F5F9`, line `#E2E8F0`, fg `#0F172A`, muted `#475569`, subtle `#64748B`, accent `#2563EB`, accent-2 `#4F46E5`, accent-fg `#FFFFFF`, success `#059669`. Adjust a value only if its contrast test fails.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** `globals.css`: `@theme` maps `--color-<token>: var(--<token>)`; `:root` holds dark values, `[data-theme="light"]` light values; `body` uses `--ink`/`--fg`; `color-scheme` set per theme. `layout.js`: `<html lang="en" suppressHydrationWarning>` and `<script dangerouslySetInnerHTML={{__html: THEME_SCRIPT}} />` in `<head>`; `themeColor` follows theme via two `viewport.themeColor` media entries. `providers.js`: RainbowKit `darkTheme`/`lightTheme` from `useTheme()` with `accentColor` = theme accent, `accentColorForeground: "#fff"`. `ThemeToggle` (Sun/Moon, `aria-label="Switch to light|dark theme"`, min 44px) in `AppHeader` and the landing header.
- [ ] **Step 6:** `npm test`, `npm run lint`, `npm run build` green. Headless: with `localStorage flashtap:theme=light` set via init script, `document.documentElement.dataset.theme === "light"` at `DOMContentLoaded`; clicking the toggle flips it and persists across reload; no console hydration errors.
- [ ] **Step 7:** Commit `feat: theme tokens and light/dark toggle`.

### Task 2: Token pass over every screen

**Files:**
- Create: `lib/themeClasses.test.js`
- Modify: every file under `app/` and `components/` that uses a forbidden class (34 files today).

**Interfaces:**
- Consumes: Task 1 tokens as classes: `bg-ink bg-panel bg-field border-line text-fg text-muted text-subtle bg-accent text-accent border-accent text-accent-fg text-success bg-success`.

- [ ] **Step 1: Failing test** `lib/themeClasses.test.js`: reads every `.js/.jsx` file under `app/` and `components/` (Node `fs`), and expects no match of `/\b(text|bg|border|from|to|via|placeholder:text)-(white|black|zinc-\d+|yellow-\d+|gray-\d+|slate-\d+)\b/` and no `#facc15`/`250,204,21`. Allowed exceptions, listed in the test by file and class: QR wrappers `bg-white`, mainnet banner `bg-red-600 text-white`, Paid overlay `text-black` on green, receipt print rules in CSS.
- [ ] **Step 2:** `npx vitest run lib/themeClasses.test.js` → FAIL listing files.
- [ ] **Step 3:** Swap classes: `text-white|text-zinc-100|200` → `text-fg`; `text-zinc-300|400` → `text-muted`; `text-zinc-500|600|700`, `placeholder:text-zinc-700` → `text-subtle` / `placeholder:text-subtle`; `bg-black` (inputs, fields) → `bg-field`; `bg-black/30` → `bg-field/60`; `border-zinc-*` → `border-line` (hover: `hover:border-subtle`); `text-black` on accent → `text-accent-fg`; `bg-yellow-300` hover → `hover:brightness-110`; `from-zinc-900 to-black` → `from-panel to-ink`; amber warnings (`text-amber-300|400`, `border-amber-400/40`) → `text-warn` / `border-warn/40`. Primary buttons: `bg-gradient-to-r from-accent to-accent-2 text-accent-fg`.
- [ ] **Step 4:** Same command → PASS; `npm test`, `npm run lint`, `npm run build` green.
- [ ] **Step 5:** Headless screenshots (390×844, both themes) of `/`, `/app`, `/pay`, `/request` (invoice tab), `/merchant`, `/funds`, `/split`, `/receipt?net=testnet&tx=0x700fab9b0a3c9122a6dec542ac0b57f6bd76eef5cd55160e5de1521548365d10`; read each and fix anything unreadable.
- [ ] **Step 6:** Commit `feat: navy/blue palette on every screen`.

### Task 3: Motion

**Files:**
- Create: `lib/motion.js`, `lib/motion.test.js`, `components/ui/CountUp.jsx`, `components/ui/DrawCheck.jsx`, `app/template.js`
- Modify: `app/globals.css`, `components/BalanceCard.jsx`, `components/PaidOverlay.jsx`, `components/Receipt.jsx`, `components/landing/SoundWaves.jsx`, `app/page.js`, `app/merchant/page.js` (chirp waves while requesting)

**Interfaces:**
- Produces: `easeOutCubic(t) -> number`; `countUpValue(from: bigint, to: bigint, t: number) -> bigint` (t clamped 0..1, exact `to` at t≥1); `<CountUp value={bigint} format={fn} />` (animates ~600 ms on change via requestAnimationFrame; shows final value at once under reduced motion); `<DrawCheck size />` (SVG circle + check with stroke-dashoffset animation).

- [ ] **Step 1: Failing tests** `lib/motion.test.js`: `easeOutCubic(0)===0`, `easeOutCubic(1)===1`, monotonic at 0.25<0.5<0.75; `countUpValue(0n, 5_000000n, 1) === 5_000000n`, `countUpValue(0n, 5_000000n, 2) === 5_000000n`, `countUpValue(2n, 10n, 0) === 2n`, `countUpValue(10n, 2n, 0.5)` between 2n and 10n (counting down works).
- [ ] **Step 2:** `npx vitest run lib/motion.test.js` → FAIL.
- [ ] **Step 3:** Implement `lib/motion.js`, `CountUp` (state updated from rAF callback, not in effect body), `DrawCheck`.
- [ ] **Step 4:** Same command → PASS.
- [ ] **Step 5:** Wire motion: `app/template.js` wraps pages in `ft-enter` (opacity 0→1, translateY 8px→0, 250 ms); BalanceCard total uses `CountUp`; PaidOverlay and Receipt use `DrawCheck` plus `ft-burst` (6 small dots radiating, 700 ms, once); merchant "Waiting for payment" shows `ft-wave` rings in accent; landing hero: two phones, waves, and a coin (`ft-coin`, 3 s loop) travelling from payer phone to merchant phone, merchant phone flips to green check at the end of each loop; cards on landing fade up on load with staggered `animation-delay`. Extend the reduced-motion block to every new class (`animation: none`, final state shown).
- [ ] **Step 6:** `npm test`, `npm run lint`, `npm run build` green. Headless: landing screenshot mid-animation in both themes; with `reducedMotion: "reduce"` emulated, the Paid check is fully drawn and the balance shows its final value immediately.
- [ ] **Step 7:** Commit `feat: motion (count-up, drawn check, page enter, landing hero)`.

### Task 4: Regression and ship

**Files:** none new (fixes only, if a check fails).

- [ ] **Step 1:** Rerun the headless flow scripts against `next start -p 3100` in dark and in light (init script sets `flashtap:theme`): landing, pay confirm with invoice (`inv3.cjs`), merchant paid (`fix1.cjs`), invoice list, split (`split.cjs`), today/CSV (`today.cjs`), receipt + print (`rc.cjs`). Expected: same text output as before the reskin, no page errors.
- [ ] **Step 2:** Receipt print media: background white, nav hidden (both themes).
- [ ] **Step 3:** Commit any fixes; push `claude/flashtap-v2`; fast-forward `main`; wait for Vercel production READY on HEAD.
- [ ] **Step 4 (owner):** check on the phone: toggle, Paid animation, passkey card, wallet popup in both themes.

## Final checks (after Task 4)
- `npm test`, `npm run lint`, `npm run build` green.
- Production READY on HEAD (`meta.githubCommitSha` = `git rev-parse HEAD`).
- Whole-branch review on the most capable model with this plan's Review Focus.
