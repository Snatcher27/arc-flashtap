# FlashTap landing page — short design (approved 2026-12-14)

Addendum to `2026-12-13-flashtap-v2-design.md`.

**Intent.** Judges open the deploy URL and land on `/`. In ~30 seconds they should understand
"pay with a sound, powered by Circle Gateway, settled on Arc" and tap **Open app**. Today `/` is the
app home (balance + tiles), which shows nothing useful without a wallet.

**Goals.** Landing at `/`; app home moves to `/app`. Works on phone and laptop. Explains the three
steps and the Circle/Arc products used. Owner approved the sketch below as-is.

**Non-goals.** No wallet connect, network switch or live data on the landing. No new dependencies.
**Anti-goals.** Marketing fluff or claims the app doesn't back up (fake numbers, fake logos or quotes).

**Sections (approved sketch).**
1. Header: logo + "Open app".
2. Hero: "Pay with a sound." + one-line explainer + **Open app** / **How it works ↓**; an animated
   two-phones-with-sound-waves visual (CSS only, still under `prefers-reduced-motion`).
3. Three steps: Chirp → Hear & confirm → Paid ✓.
4. Built on Arc + Circle: Gateway unified balance (Base, Avalanche, Arc → spent instantly on Arc);
   Bridge Kit to add funds from Ethereum; settles in USDC on Arc.
5. Trust lines: Testnet and Mainnet · full recipient address always shown · you pay the fee, the
   merchant gets the exact amount.
6. Closing **Open app** button.

**Approaches.** (a) `AppShell` skips header/bottom nav when the path is `/`: smallest change, all
routes stay put. (b) Route groups `app/(site)` / `app/(app)` with separate layouts: cleaner split
but moves every page. (c) Landing on `/` only when no wallet is connected: confusing for returning
users. **Picked (a)** (Claude's call; owner handed over the how).

**Changes.** New `app/page.js` = landing; old home → `app/app/page.js`; BottomNav "Home" and the
header logo link → `/app`; `AppShell` renders bare children on `/`. Landing copy in English.

**Left to the builder.** Exact copy wording, animation detail, laptop layout.
