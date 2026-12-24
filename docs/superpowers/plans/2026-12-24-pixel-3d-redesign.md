# PixelForce-style Redesign with 3D Landing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give FlashTap a PixelForce-style look in its own lime-and-black colours, a three.js + Blender 3D hero on the
landing page, light motion across the app, and a 3D coin on the paid screen, without slowing the pay flow.

**Architecture:** New colour tokens and two fonts drive every screen; a few shared UI pieces (Highlight, NightSection,
Reveal, Tilt, ArrowRow, Faq) restyle the app and landing. Blender builds one `.glb` (tap card + coin) and a still
render from a committed script; react-three-fiber shows it on `/` only, behind a capability check with the still
image as fallback. The paid coin reuses the same model and loads on demand.

**Tech Stack:** Next 15, React 18, Tailwind 4 `@theme`, plain JS, Vitest (`lib/**/*.test.js`, node env), `three`,
`@react-three/fiber@8`, `@react-three/drei@9`, Blender (`bpy` or the Blender app) on the build machine only.

**Spec:** `docs/superpowers/specs/2026-12-24-pixel-3d-redesign-design.md`

## Global Constraints

- No change to flows, logic, payments, contract calls, routes, or screen text (landing wording may be regrouped; claims stay).
- Style only from pixelforce.com: no copying of its text, photos, logo, icons, or one-to-one page structure; no partner logos, awards or testimonials.
- FlashTap lime `#C6F432` is the brand colour: primary buttons lime with black text in both themes; highlighter lime behind black text.
- Light cream is the default theme when nothing is stored; the stored `flashtap:theme` choice still wins; no flash of the wrong theme.
- Fonts: "Anybody" (headings, italic for emphasis words) and "Inter" (everything else), via `next/font/google`.
- three.js code only on `/` (and the on-demand paid coin); `/pay`, `/merchant`, `/request` First Load JS may grow by at most 5 kB.
- 3D falls back to the still render under `prefers-reduced-motion`, no WebGL, Save-Data, or low-end device; the page never waits on 3D.
- Models: one `public/3d/flashtap.glb` under 300 KB with nodes named `Card` and `Coin`; still render `public/3d/hero.webp`.
- QR codes and the printed receipt keep a white background.
- Lint rules: no setState directly in an effect body, no ref reads during render. Plain JS.
- Every commit ends with exactly:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`
  `Claude-Session: https://claude.ai/code/session_01Ge5DBbVfx8LWUpD8XVD3Qk`
- Ship in stages (Task 3 ends stage 1, Task 4 stage 2, Task 6 stage 3, Task 7 stage 4); after each stage the controller
  pushes `claude/flashtap-v2`, sends the owner the Vercel preview URL, and fast-forwards `main` only after the owner's OK.

## Review Focus

1. JavaScript slow, failed, or no IntersectionObserver: everything wrapped in `Reveal` is still visible (nothing stays hidden).
2. Low-end phone, no WebGL, reduced motion, or a lost WebGL context: hero shows the still image, never a blank box or an error.
3. Light mode on cream: accent text, muted text, and the lime button stay readable (contrast tests in `lib/theme.test.js`).
4. Pay flow weight: `/pay`, `/merchant`, `/request` First Load JS stays within 5 kB of the baseline, and no three.js chunk loads there.
5. Paid screen when the model is slow or missing: "Paid", the amount and the explorer link show at once; the coin only adds.

---

### Task 1: Tokens, default light theme, fonts

**Files:**
- Modify: `lib/theme.js`, `lib/theme.test.js`, `app/globals.css`, `app/layout.js`, `app/providers.js` (RainbowKit accent → brand)

**Interfaces:**
- Produces: tokens (CSS vars + Tailwind colours) `brand`, `brand-fg`, `night`, `night-fg`, `night-muted`, `night-line`
  in both themes; `resolveTheme(stored) -> "dark" | "light"`; CSS vars `--font-display` (Anybody) and `--font-sans` (Inter);
  Tailwind `font-display`.

- [ ] **Step 0: Record the bundle baseline.** Run `npm run build` and save the route table to
  `.superpowers/sdd/2026-12-24-pixel-3d-redesign/baseline-build.txt` (First Load JS for `/pay`, `/merchant`, `/request`).
- [ ] **Step 1: Write failing tests** in `lib/theme.test.js`:
  - `resolveTheme("dark")` is `"dark"`, `resolveTheme("light")` is `"light"`, `resolveTheme(null)` and `resolveTheme("garbage")` are `"light"`.
  - `THEME_SCRIPT` contains `flashtap:theme` and does not contain `prefers-color-scheme`.
  - Per theme: `contrast(brand-fg, brand) >= 7`, `contrast(night-fg, night) >= 7`, `contrast(night-muted, night) >= 4.5`, all existing checks kept.
  - `TOKENS.light.ink === "#FDFCF9"`, `TOKENS.dark.brand === TOKENS.light.brand === "#C6F432"`.
  - The existing globals.css parity test covers the new tokens.
- [ ] **Step 2:** `npx vitest run lib/theme.test.js` → FAIL.
- [ ] **Step 3: Implement.**
  - Light values: ink `#FDFCF9`, panel `#FFFFFF`, field `#F4F3EE`, line `#E6E4DC`, fg `#0A0A0A`, muted `#4B4B4B`, subtle `#6B6B6B`.
  - Light keeps accent `#3F6212`, accent-2 `#4D7C0F`, accent-fg `#FFFFFF`, and the current success, warn and danger values.
  - Both themes: brand `#C6F432`, brand-fg `#0A0A0A`, night `#0A0A0A`, night-fg `#FAFAFA`, night-muted `#A3A3A3`, night-line `#1F1F1F`.
  - Dark keeps its current values.
  - `THEME_SCRIPT` falls back to `"light"`.
  - Layout loads Anybody (700, 800; normal and italic) and Inter (variable) through `next/font/google` as CSS vars on `<html>`, and sets `themeColor` to the cream value.
  - RainbowKit `accentColor` uses `brand` / `brand-fg`.
- [ ] **Step 4:** `npx vitest run && npm run lint && npm run build` → all pass.
- [ ] **Step 5: Commit** `feat: cream default theme, brand tokens and display font`.

### Task 2: Shared UI pieces

**Files:**
- Create: `lib/motion.js`, `lib/motion.test.js`, `components/ui/Highlight.jsx`, `components/ui/NightSection.jsx`,
  `components/ui/Reveal.jsx`, `components/ui/Tilt.jsx`, `components/ui/ArrowRow.jsx`, `components/ui/Faq.jsx`
- Modify: `components/ui/Button.jsx`, `components/ui/Card.jsx`, `app/globals.css`

**Interfaces:**
- Consumes: Task 1 tokens, `font-display`.
- Produces:
  - `tiltFor({ x, y, width, height }, max = 6) -> { rx, ry }` (degrees; centre → 0, edges → ±max, input outside the box clamped).
  - `<Highlight>` wraps heading words in a lime block with black text.
  - `<NightSection className>` is a black full-width section with a faint grid; inside it the tokens read light-on-dark.
  - `<Reveal as delay>` fades and rises when it scrolls into view.
  - `<Tilt max>` leans toward a fine pointer; on touch it gives a slight press-in.
  - `<ArrowRow href title text>` is a list row with a square → button.
  - `<Faq items=[{q,a}]>` uses `<details>`, with a round + that turns to ×.
  - `Button` gets `variant="primary"` (bg-brand, text-brand-fg) and a new `arrow` prop that appends → .
  - `Card` restyled: radius 16px, border-line, soft shadow.

- [ ] **Step 1: Write failing tests** in `lib/motion.test.js`:
  - `tiltFor({x:50,y:50,width:100,height:100})` equals `{rx:0, ry:0}`.
  - The top-left corner `(0,0)` gives `{rx:6, ry:-6}`.
  - `(200,-50)` clamps to `{rx:6, ry:6}`.
  - With `max=10` the corner gives ±10.
  - Zero width or height gives `{rx:0, ry:0}`.
- [ ] **Step 2:** `npx vitest run lib/motion.test.js` → FAIL.
- [ ] **Step 3: Implement.**
  - **Reveal, no hidden content without JS (Review Focus 1):**
    - Content is visible by default.
    - A layout-level script adds `data-reveal="on"` to `<html>` only when IntersectionObserver exists and reduced motion is off.
    - The CSS hides `.ft-reveal:not(.is-in)` only under `[data-reveal="on"]`.
    - A 3 s safety timeout marks everything in.
  - **Tilt:** listens only when `matchMedia("(pointer: fine)")` matches and reduced motion is off. It writes a CSS transform from `tiltFor` in the event handler, with no state per mouse move.
  - **Motion styles:** all new animations live in globals.css and go off under `prefers-reduced-motion`.
- [ ] **Step 4:** `npx vitest run && npm run lint && npm run build` → pass.
- [ ] **Step 5: Commit** `feat: shared redesign pieces (highlight, night section, reveal, tilt, faq)`.

### Task 3: Restyle the app screens (stage 1)

**Files:**
- Modify: `components/AppHeader.jsx`, `components/BottomNav.jsx`, `components/BalanceCard.jsx`, `components/EscrowDeal.jsx`,
  `components/ActivityList.jsx`, `components/InvoiceList.jsx`, the page headings in `app/*/page.js`,
  and any `bg-gradient-to-r from-accent` button (3 places) → `Button`/brand.

**Interfaces:** Consumes Task 2 pieces. Produces nothing new.

- [ ] **Step 1: Restyle.**
  - Screen titles use `font-display`.
  - BalanceCard and the escrow deal card are wrapped in `Tilt`.
  - Activity, deal and invoice list items are wrapped in `Reveal` with a 60 ms stagger.
  - The header and bottom nav get the new card style.
  - No text or logic changes.
- [ ] **Step 2: Browser check.**
  - Run `npm run build && npx next start -p 3100`.
  - Use Playwright with the repo's TestWallet mock. The controller gives its path.
  - Screenshot `/app`, `/pay`, `/request`, `/merchant`, `/funds`, `/escrow?net=testnet&id=1`, `/receipt` at 390×844 in light and in dark.
  - Check there are no page errors, and the QR and receipt are still white.
  - Kill only your own server.
- [ ] **Step 3:** `npx vitest run && npm run lint && npm run build`. Compare First Load JS for `/pay`, `/merchant` and `/request` with the baseline: within 5 kB.
- [ ] **Step 4: Commit** `feat: redesign app screens`. *(Stage 1 gate: controller sends the preview to the owner.)*

### Task 4: Landing layout (stage 2)

**Files:**
- Modify: `app/page.js`
- Create: `components/landing/CardStack.jsx`, `lib/landing.js`, `lib/landing.test.js`

**Interfaces:**
- Consumes: Task 2 pieces.
- Produces:
  - `HERO_SLOT`, the hero's right column. It keeps `<SoundWaves />` until Task 6 replaces it.
  - `FAQ_ITEMS` and `STACK_CARDS` in `lib/landing.js`.
  - `nextCard(i, n) -> (i + 1) % n`.

- [ ] **Step 1: Write failing tests** in `lib/landing.test.js`:
  - `nextCard(3,4) === 0`.
  - `STACK_CARDS` has 4 entries titled `Tap to pay`, `Escrow`, `Split`, `Merchant`.
  - Every `FAQ_ITEMS[i].a` is non-empty.
  - No FAQ answer contains a number that isn't already on the landing page or in the README. The test lists the allowed numbers (`0.7s`, `3 days`, `14 days`, `50/50`).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.** The new landing:
  - **Hero:** Anybody heading with one `Highlight` and one italic phrase; the existing text and buttons (brand primary); PROOF and LiveStats as a big-number row.
  - **CardStack:** a fanned, auto-cycling stack, 3.5 s per card. It pauses on hover or focus, and under reduced motion it is static. The cards are drawn in HTML/CSS with the FlashTap UI, with no photos.
  - **Sections:** problems and audiences as Cards with `Reveal`; "How it works" as 3 numbered phases on `NightSection`; Built on Arc and Circle as `ArrowRow`s; the trust list; a FAQ of 5–6 items about escrow, fees, testnet and mainnet, no mic, and privacy, using facts from the README; the closing CTA.
  - **Escrow:** add it to the audiences, using the README's escrow wording.
  - **Footer:** unchanged.
- [ ] **Step 4: Browser check.** Screenshot `/` at 1440×900 and 390×844, light and dark. Reload with JS disabled and confirm every section is visible. Check there are no page errors.
- [ ] **Step 5:** `npx vitest run && npm run lint && npm run build` → pass.
- [ ] **Step 6: Commit** `feat: PixelForce-style landing layout`. *(Stage 2 gate.)*

### Task 5: Blender models

**Files:**
- Create: `scripts/3d/build_models.py`, `public/3d/flashtap.glb`, `public/3d/hero.webp`, `lib/glb.js`, `lib/glb.test.js`
- Modify: `package.json` (script `"3d:build"`), `README.md` (how to rebuild)

**Interfaces:**
- Produces:
  - `readGlb(buffer) -> { json, binLength }`, which parses the GLB header and JSON chunk.
  - Models: `flashtap.glb` with nodes `Card` and `Coin`; materials `CardBody` (glossy black), `Bolt` (lime `#C6F432`, slight emission) and `CoinBody` (brushed metal) with a lime rim.
  - The `Coin` is centred at the origin, so it can be used alone.

- [ ] **Step 1: Write failing tests** in `lib/glb.test.js`, against the real file:
  - `readGlb` on `public/3d/flashtap.glb` finds nodes named `Card` and `Coin`.
  - The file size is under 300 000 bytes.
  - `public/3d/hero.webp` exists and is under 200 000 bytes.
- [ ] **Step 2:** run → FAIL (no files yet).
- [ ] **Step 3: Implement** `scripts/3d/build_models.py`.
  - Run it headless: `python3 build_models.py` with `pip install bpy` in a venv. If no bpy wheel fits this Python, use `apt-get install -y blender` and `blender -b -P build_models.py`. Note which one worked in the README.
  - **Card:** a rounded slab about 85.6×54×4 mm in scene units, with a bevel, the lime bolt embossed and a small "FlashTap" wordmark.
  - **Coin:** a cylinder with a ridged edge and the bolt on both faces. Don't use the USDC or Circle logo.
  - **Export:** glTF binary with Draco off and modifiers applied.
  - **Still render:** render a 1200×900 still to `hero.webp` in Eevee, with the card tilted, two coins and a transparent background.
- [ ] **Step 4:** `npm run 3d:build && npx vitest run` → pass.
- [ ] **Step 5: Commit** `feat: Blender-built tap card and coin models`.

### Task 6: 3D hero on the landing page (stage 3)

**Files:**
- Create: `lib/device.js`, `lib/device.test.js`, `components/landing/Hero3D.jsx`, `components/landing/HeroScene.jsx`
- Modify: `app/page.js` (replace `SoundWaves` in `HERO_SLOT`), `package.json` (add `three`, `@react-three/fiber@8`, `@react-three/drei@9`)

**Interfaces:**
- Consumes: Task 5 files, Task 4 `HERO_SLOT`.
- Produces: `canRender3D({ reducedMotion, webgl, saveData, cores, memory }) -> boolean`, also used by Task 7.

- [ ] **Step 1: Write failing tests** in `lib/device.test.js`:
  - All good (`reducedMotion:false, webgl:true, saveData:false, cores:8, memory:8`) → `true`.
  - Each of these alone → `false`: `reducedMotion:true`, `webgl:false`, `saveData:true`, `cores:4`, `memory:2`.
  - `memory: undefined` with 8 cores → `true`, because Safari doesn't report memory.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3: Implement.**
  - **Hero3D:** renders `<img src="/3d/hero.webp">` first, with fixed width and height so nothing jumps. After mount, in an event or idle callback rather than in render, it checks `canRender3D` and then loads `HeroScene` with `next/dynamic({ ssr:false })`. It swaps to the scene only once the scene's first frame is drawn.
  - **HeroScene:** a react-three-fiber `Canvas` with `dpr={[1,1.5]}` and drei `useGLTF("/3d/flashtap.glb")`.
    - The card turns slowly and leans toward the pointer, up to about 10°.
    - Two `Coin` clones orbit the card.
    - The scene scrolls gently with the page.
    - Lighting is an environment light plus a lime rim light.
    - When the canvas is off screen, `frameloop` goes to `"demand"`.
    - If the WebGL context is lost, or the model fails to load, it shows the image again (Review Focus 2).
- [ ] **Step 4: Browser check.**
  - Desktop: `/` shows the canvas, with no page errors.
  - With `prefers-reduced-motion` emulated, only the image shows and no `.glb` request is made.
  - On `/pay`, the network log has no request for a three.js chunk or the `.glb`.
- [ ] **Step 5:** `npx vitest run && npm run lint && npm run build`. Compare `/pay`, `/merchant` and `/request` First Load JS with the baseline: within 5 kB.
- [ ] **Step 6: Commit** `feat: three.js 3D hero on the landing page`. *(Stage 3 gate.)*

### Task 7: 3D coin on the paid screen (stage 4)

**Files:**
- Create: `components/PaidCoin.jsx`
- Modify: `components/PaidOverlay.jsx`

**Interfaces:** Consumes `canRender3D` from Task 6, and the `Coin` node from Task 5.

- [ ] **Step 1: Implement.**
  - `PaidCoin` renders nothing until it has checked `canRender3D`. It then loads its scene with `next/dynamic({ ssr:false })`.
  - The coin spins once, about 1.1 s, behind the check mark, then fades out.
  - The `DrawCheck`, "Paid", the amount, the explorer link and the sound all show and play at once, exactly as today (Review Focus 5).
  - If loading fails, nothing is shown.
- [ ] **Step 2: Browser check.**
  - Trigger `PaidOverlay` on a stubbed payment, or in a small test harness page that's removed before commit.
  - Check that "Paid" and the amount are visible straight away.
  - With the `.glb` route blocked, the overlay still renders and there are no page errors.
  - With reduced motion, no `.glb` request is made.
- [ ] **Step 3:** `npx vitest run && npm run lint && npm run build`. Check that `/pay` First Load JS is within 5 kB of the baseline (the coin is a separate chunk).
- [ ] **Step 4: Commit** `feat: 3D coin on the paid screen`. *(Stage 4 gate.)*
