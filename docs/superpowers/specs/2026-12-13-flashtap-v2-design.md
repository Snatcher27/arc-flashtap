# FlashTap v2 — Design

Date: 2026-12-13 · Deadline: **2026-12-31** (submission)

## 1. Intent and why

FlashTap is a USDC payments web app on Arc Testnet. Today it is a single page that sends USDC on Arc,
shows a receive QR and keeps a browser-only history. The owner is entering it for the **Arc regional-chapter
microgrant**: the Arc team picks 4–5 builders per chapter and funds them. Judges will look at it and try it.

So v2 must:
- feel like nothing they have seen before (the owner's ask: "something nobody has thought of, that everyone likes"),
- put a **Circle / Arc product at the centre** — this is a hard requirement from the owner, the main feature must be built on one,
- be something a judge can actually run on testnet, not a slideshow,
- survive a **live on-stage demo by the owner in front of the judges** (owner's answer) — two phones, a room that may be noisy.

The chosen hook: **Sound Pay powered by Circle Gateway** — a merchant's phone "chirps" a payment request; the
customer's phone hears it and pays from a *unified USDC balance across chains* (Circle Gateway), settling on Arc to the
merchant in about a second. Bridge Kit (CCTP) is the second Circle product, used to bring funds onto Arc.

## 2. Goals, non-goals, anti-goals

**Goals (in priority order — build top-down, each tier must be demo-ready before the next starts)**

P0 — the hero (must ship)
1. **Sound Pay**: data-over-sound payment request (address + amount + note + request id) between two browsers. QR of the same request as fallback.
2. **Gateway pay**: customer pays a heard/scanned request from their Gateway unified balance (any supported chain) → minted on Arc to the merchant.
3. **Merchant mode**: enter amount → chirp → screen waits → live "✓ Paid $X from Base Sepolia in 0.8s".
4. **Unified balance**: show Gateway balance per chain + total; deposit USDC into Gateway from Arc Testnet / Base Sepolia / Avalanche Fuji.

P1 — make it a complete, beautiful app
5. Full redesign: mobile-first, dark, one consistent design system; home with balance card + Send / Request / Scan / Merchant actions.
6. **Add funds via Bridge Kit**: bridge USDC from Ethereum Sepolia (and other Bridge-Kit testnet chains) to Arc.
7. **Real activity feed** from chain (incoming + outgoing on Arc), replacing localStorage-only history.
8. **Request link**: `/pay?…` link + QR carrying the same payload as the chirp; opens prefilled.
9. Direct send on Arc (today's feature, rebuilt), with balance check and a confirm sheet; proper inline errors, no `alert()`.
10. Multi-wallet connect via RainbowKit (already a dependency, unused today).

P2 — if time allows (in this order)
11. Contacts / address book (local).
12. Batch payout (pay many addresses, e.g. CSV paste).
13. Split bill (total ÷ people → one request link/chirp per person, local tracking).

Wrap-up (reserve the last ~3 days): README rewrite, judge quick-start page (faucet links, two-phone demo steps), demo video script, Vercel deploy.

**Non-goals**: a database or user accounts,
native mobile apps, Voice Pay, claim links / custom contracts, Circle Modular Wallets (Arc support unconfirmed).

**Anti-goals (would be a failure even if it "works")**
- The live demo breaks on stage because of a server we run or a flaky step with no fallback.
- Anything faked: a "Paid" screen that is not driven by a real on-chain event, mocked balances, etc.
- A judge needs more than wallet + faucet to try it.
- Circle products bolted on as a side page instead of being the payment path itself.

## 3. Constraints and known facts

- Stack stays: Next.js 15 App Router, React 18, wagmi 2 / viem 2, RainbowKit 2, Tailwind 4 (all already in package.json). Plain JS (repo is JS today).
- Arc Testnet: chain id `5042002`, RPC **`https://rpc.testnet.arc.io`** (the old `rpc.testnet.arc.network` no longer resolves — verified 2026-12-13), USDC `0x3600000000000000000000000000000000000000` (ERC-20 interface, 6 decimals; gas is paid in USDC).
  Explorer: **`https://explorer.testnet.arc.io`** (Blockscout; `/api/v2/stats` answers 200). Verified on 2026-12-13 via the new RPC: USDC `decimals()` = 6, GatewayMinter is deployed on Arc.
- **Gateway (testnet)** — from Circle's official sample `circlefin/arc-multichain-wallet` (`lib/circle/gateway-sdk.ts`):
  - API base `https://gateway-api-testnet.circle.com/v1` — `POST /balances`, `POST /transfer`, `GET /transfers/{id}`, `GET /info`. Sample calls them with **no API key**.
  - GatewayWallet `0x0077777d7EBA4688BDeF3E311b846F25870A19B9`, GatewayMinter `0x0022222ABE238Cc2C7Bb1f21003F0a260052475B` (same on all chains).
  - Domains: Avalanche Fuji `1`, Base Sepolia `6`, Arc Testnet `26`. USDC: Fuji `0x5425890298aed601595a70ab815c96711a31bc65`, Base Sepolia `0x036CbD53842c5426634e7929541eC2318f3dCF7e`.
  - Deposit = `approve` then `GatewayWallet.deposit(token, value)` — **never** a plain ERC-20 transfer to the GatewayWallet (funds are lost).
  - Pay = sign EIP-712 `BurnIntent{maxBlockHeight, maxFee, spec: TransferSpec}` (domain `{name:"GatewayWallet", version:"1"}`), POST to `/transfer`, get `attestation` + `signature` (poll `/transfers/{id}` if not immediate), then call `GatewayMinter.gatewayMint(attestation, signature)` on Arc. `destinationRecipient` = merchant, `destinationCaller` = zero address (anyone may mint).
  - Deposits only show in the balance after the source chain finalises — slow on Sepolia-type chains, so the demo pre-funds Gateway ahead of time.
- **Bridge Kit**: npm `@circle-fin/bridge-kit` (1.17.x) with `@circle-fin/adapter-viem-v2`; wraps CCTP v2 for frontend use.
- **ggwave** (npm 0.4.0, WASM, last published 2022) for data-over-sound; has Reed-Solomon error correction, audible and ultrasonic protocols, ~140-byte payload cap.
- Browser mic access needs HTTPS and a user gesture; iOS Safari is the most restrictive — must be tested on a real iPhone and Android.
- Gateway API **verified 2026-12-13**: `/v1/balances`, `/v1/info` answer without a key and send `access-control-allow-origin: *` (preflight for `POST /transfer` allowed) → the browser calls Gateway directly, **no proxy route**. `/v1/info` lists 13 testnet domains incl. Ethereum Sepolia `0`, Base Sepolia `6`, Avalanche Fuji `1`, Arbitrum Sepolia `3`, Arc Testnet `26` (USDC, EURC, cirBTC on Arc).
- **Balances**: always read USDC via the ERC-20 `balanceOf` (6 decimals). Never use the native-balance hook for display — today's `app/wagmi.js` declares the native currency with 18 decimals while Circle's sample uses 6, so native reads risk a 10^12 error.
- The current code: `app/page.js` and several components are bloated with hundreds of KB of whitespace; `SecurityCard.jsx` is empty. v2 rewrites the UI; only chain config / ABI bits are worth keeping.
- Testing: the dev session now reaches the Gateway API, Circle/Arc docs and testnet RPCs (personal environment `arc-flashtap`). Arc moved to the `arc.io` domain; the new RPC and explorer are reachable from the dev session. The **owner tests on 2 real phones (Android + iPhone if possible) whenever asked** — the plan should schedule a phone check at the end of every P0 step that touches mic, wallet or sound.
- WalletConnect (Reown) project ID: provided by the owner (existing Arc FlashTap project); read from `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` (`.env.local` locally, Vercel env in deploy). Not a secret.

## 3b. Testnet **and** Mainnet (owner requirement, added 2026-12-13)

The app must work on both Arc Testnet and Arc Mainnet (public since 2026-09-16). Verified from the dev session on 2026-12-13:

| | Testnet | Mainnet |
|---|---|---|
| Arc chain id | `5042002` | `5042` (`0x13b2`) |
| Arc RPC | `https://rpc.testnet.arc.io` | `https://rpc.mainnet.arc.io` (public, answers) |
| Explorer | `https://explorer.testnet.arc.io` (Blockscout API works) | `https://explorer.arc.io` (API returned 403 → use RPC `getLogs` for history) |
| Arc USDC | `0x3600…0000`, 6 decimals | same address, 6 decimals |
| Gateway API | `https://gateway-api-testnet.circle.com/v1` | `https://gateway-api.circle.com/v1` (no key, CORS `*`) |
| GatewayWallet | `0x0077777d7EBA4688BDeF3E311b846F25870A19B9` | `0x77777777Dcc4d5A8B6E418Fd04D8997ef11000eE` |
| GatewayMinter | `0x0022222ABE238Cc2C7Bb1f21003F0a260052475B` | `0x2222222d7164433c4C09B0b0D809a9b52C04C205` (deployed on Arc) |
| Gateway sources in app | Arc (26), Base Sepolia (6), Avalanche Fuji (1) | Arc (26), Base (6, USDC `0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`) |
| Bridge Kit "Add funds" | Ethereum Sepolia → Arc | Ethereum → Arc |

Rules:
- **One deployment, in-app network switch** (Testnet / Mainnet), remembered in `localStorage`, **default Testnet** (judges and demos use testnet). Every address, URL and chain list comes from one per-network config object; no address is hard-coded anywhere else.
- **Mainnet = real money**: a persistent red "MAINNET · real USDC" badge in the header, an extra line on every confirm screen, faucet links hidden, and the switch to Mainnet asks for confirmation once.
- Request payloads (chirp / QR / link) carry the network, and the payer's app refuses (with a clear message) to pay a request from the other network — a testnet chirp must never trigger a mainnet payment.
- Mainnet is tested by the owner with small real amounts (~$5 USDC on Arc + ~$5 on Base for one Gateway pay, plus fees); this is the owner's money, so mainnet checks are few and scheduled.
- Known limit: native-USDC transfers on Arc emit no ERC-20 `Transfer` log, so a payment sent as a native transfer by another app will not be detected by Merchant mode or the activity feed. FlashTap itself always pays via the ERC-20 `transfer` or Gateway mint.

## 4. Approaches considered

**Circle product at the centre**
- A. **Gateway unified balance as the payment path** — *chosen*. Instant cross-chain spend matches the "Flash" name and the sound-pay moment; fewer submissions will use it than CCTP.
  Cost: Gateway API integration + one-time deposit step; payer needs a little Arc USDC to call `gatewayMint`.
- B. Bridge Kit / CCTP as the payment path — simplest SDK, best docs, but transfers take seconds+ and it is the obvious choice many will make. Used instead for "Add funds" (P1).
- C. Circle Modular Wallets (passkeys) — best onboarding, but Arc support unconfirmed; too risky for 18 days.

**Sound transport**
- A. **ggwave** — *chosen*. Proven, error-corrected, tiny. Risk: old package, WASM setup in Next.js.
- B. Custom Web Audio FSK — full control, but writing error correction from scratch is the biggest schedule risk.
- C. Chirp only a short code, data on a server — shortest chirp, but adds a server that can fail mid-demo (anti-goal).

Default chirp is **audible** (judges hear it; more reliable); ultrasonic is a toggle. The owner left these "how" choices to Claude.

## 5. The design as the user meets it

**Home**: header with wallet connect (RainbowKit). Big card: total USDC = Arc wallet balance + Gateway unified balance, with per-chain breakdown on tap. Four big actions: **Pay (listen/scan)**, **Request**, **Merchant**, **Add funds**. Below: live activity feed.

**Merchant mode** (the demo opener)
```
[ $5.00 ]  note: "Chai"
[ 🔊 Chirp request ]   [ show QR ]
→ "Waiting for payment…" (pulsing)
→ "✓ Paid $5.00 · from Base Sepolia via Gateway"   + confetti/sound + explorer link
```
"Paid" must come from a real Arc event: a USDC `Transfer` to the merchant (Gateway mints show as transfers from the zero address) observed after the request was created, matching the requested amount (allow for the Gateway fee if it is taken from the value). **Timing honesty**: the "settled in X s" number is shown on the **payer's receipt** and means mint-tx submitted → confirmed on Arc. The merchant screen shows no speed number (its wall-clock would include the customer's wallet approval time and misrepresent Arc's speed).

**Pay (customer)**: tap → mic listens (QR scan tab as fallback) → request card prefilled (merchant, amount, note) → confirm card **always shows the full recipient address** (plus contact name if saved); if more than one request was heard, show all of them and let the user pick; **never auto-pay** → choose source: Arc wallet (direct transfer) or Gateway balance (auto-pick the chain with enough balance, user can override) → wallet signs → progress steps (signed → attested → minted on Arc) → receipt.

**Request**: amount + note → shows chirp button, QR, and copyable `/pay` link — all three carry the same payload.

**Unified balance / Deposit**: per-chain Gateway balances, "Deposit" flow per chain (switch network → approve → deposit), with a clear note that deposits appear after source-chain finality.

**Add funds**: Bridge Kit flow Sepolia → Arc with progress.

**Activity**: on-chain incoming/outgoing on Arc with labels (Sound Pay, Gateway, Direct, Bridge) — labels from local metadata where the chain cannot tell.

**Judge quick-start page** (`/demo`): what FlashTap is, faucet links, "2-phone demo in 60 seconds" steps.

**Payload (chirp, QR and link share one format)**: version, recipient (20 bytes), amount in USDC base units, request id (4 bytes random), note (≤ 24 chars). Encoded compactly to stay well under ggwave's cap.

## 6. Calls made by Claude (owner to check)

- **Fee**: the merchant receives exactly the requested amount; the Gateway fee is paid by the payer and shown on their confirm screen. "Paid $5.00" means $5.00 arrived. (If testing shows Gateway deducts the fee from `value`, the payer's intent is grossed up so the merchant still gets exactly $5.00.)
- **Strict per-request match**: for Gateway pays, the burn intent's `salt` embeds the request id; the merchant decodes the `gatewayMint` call data on Arc (attestation contains the TransferSpec) to match the request id and read `sourceDomain` ("from Base Sepolia"). Direct Arc transfers fall back to exact amount + recipient + after-request-time matching.
- **Judges self-serve**: judges can deposit on Arc Testnet (fast finality) and pay Arc→Arc via Gateway; cross-chain deposits (Base Sepolia / Fuji) are supported with an honest "waiting for finality" state. One person can be merchant and customer on two devices/tabs, even with the same wallet.
- **Gas preflight**: the payer's wallet calls `gatewayMint` on Arc (`destinationCaller` = zero), so before asking for any signature the app checks the payer has enough Arc USDC for gas (~0.01). If not, it stops with a clear message + Arc faucet link — a payer with funds only on Base Sepolia must not end up with a signed intent and a stuck "Waiting…" merchant screen. The owner's demo wallets are pre-funded on Arc for gas.
- **Stage demo kit** (because the demo is live): pre-funded demo wallets (Gateway balance on Base Sepolia + Arc gas), a rehearsal checklist, chirp volume / protocol tuned for a noisy room, and QR as the instant fallback if sound fails on stage.
- **Phones**: support both the wallet's in-app browser and Safari/Chrome + WalletConnect; if the in-app browser blocks the mic, the request opens via QR / `/pay` link instead. Prompts are minimised (chain switch only when needed).

## 7. Left to the builder

- Exact project structure, component breakdown, state management, test setup.
- `maxFee` policy (sample: 10% under 10 USDC, else 2.01 USDC cap).
- Source of chain history (explorer API vs. RPC logs).
- ggwave protocol choice and volume; payload encoding details.
- Visual design details within "mobile-first, dark, consistent, premium" — keep FlashTap's yellow accent unless it fights the new design.
