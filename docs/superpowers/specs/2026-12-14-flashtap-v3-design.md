# FlashTap v3 — "Get paid in USDC from anywhere"

Date: 2026-12-14. Status: approved by owner in chat ("Haan ye sahi hai, shuru krdo").
Extends (does not replace) `2026-12-13-flashtap-v2-design.md`. Builds on branch `claude/flashtap-v2`, where v2 Tasks 1–11 are done.

## Intent and why

v2 works: the owner tested it on two phones. On its own, though, it is a demo. Sound Pay is a fun way to pay, but in India UPI already makes local payments free and instant. The owner asked for upgrades that solve real problems so that many people would use FlashTap. This is for the Arc regional microgrant: deadline 2026-12-31, live demo in front of judges.

The real problem: **people who earn or hold USDC find it hard to get paid and to spend it in person.**
- Their USDC is spread across chains.
- Paying needs a copied address, the right chain and a gas token.
- A new user has no wallet at all.

Positioning: *"Get paid in USDC from anywhere — any chain, one tap or one sound, settled in seconds."* Sound Pay stays as the live-demo hook. The value is Circle Gateway (any chain, one balance) plus easy onboarding.

Target users, in order:
1. Freelancers and remote workers paid in USDC by foreign clients. Today PayPal or a bank wire costs 3–5% and takes days.
2. Small merchants and event vendors who take USDC in person.
3. Friends splitting a bill, which is the easiest way for the app to spread.

## Goals

1. **Passkey onboarding.** A new user creates a wallet with fingerprint or Face ID: no extension, no seed phrase. Gas on Arc is sponsored.
2. **Invoice / payment link.** A freelancer creates an invoice (name, what it is for, amount, optional due date) and sends a link. The client pays from any chain via Gateway, or directly on Arc. Both get a receipt anyone can verify on-chain.
3. **Merchant summary.** Today's total, a list of incoming payments, and a CSV export for accounting.
4. **Split bill.** Same as v2 Task 14.
5. **Pitch.** The landing page, README and demo script tell the problem → user → solution story.

## Non-goals

- Contacts and batch payout (v2 Tasks 12–13) are dropped. With 17 days left, one polished flow beats ten half-done ones.
- No backend database and no accounts. Everything lives in the link, the chain and the browser.
- No fiat on- or off-ramp.
- Passkey wallets paying via Gateway from other chains is a stretch goal only.

## Anti-goals (failure even if it "works")

- Showing **Paid** for anything not proven by an on-chain event. This is unchanged from v2.
- A passkey user losing their wallet because the recovery limits were never stated in the UI.
- Mainnet passkey wallets switched on without a Gas Station policy, so users hit cryptic AA21 or 155509 errors.
- Breaking the v2 flows: Sound Pay, merchant, Gateway pay, Bridge Kit, landing.
- Any secret in git. The Circle client key lives in env only.

## Constraints and facts found (2026-12-14 recon)

**Circle Modular Wallets** (`@circle-fin/modular-wallets-core`):
- Passkey (WebAuthn) smart accounts, ERC-4337/6900.
- Supported on **Arc mainnet and testnet**. Transport paths `/arcTestnet` and `/arc` on `https://modular-sdk.circle.com/v1/rpc/w3s/buidl`.
- Gas sponsorship with `paymaster: true`.
- Can act as an **EIP-1193 provider** (docs: `wallets/modular/use-as-eip-1193-provider`).
- The SDK pins an exact viem version (`2.55.11` for core 1.0.16). Check this against the repo's viem and wagmi before installing.

**Owner setup in Circle Console**, needed before the passkey task can be checked end to end:
- Create a **Client Key** (`TEST_CLIENT_KEY:...` for testnet).
- Set the **Passkey Domain** to the deployed domain. Passkeys are domain-bound, so this needs a stable URL.
- Mainnet needs a `LIVE_CLIENT_KEY` plus a **Gas Station paymaster policy**, which bills the owner.
- Env vars: `NEXT_PUBLIC_CIRCLE_CLIENT_KEY` and `NEXT_PUBLIC_CIRCLE_CLIENT_URL`, set in Vercel and `.env.local`. Never committed.

**Domain:**
- Passkeys need a stable public domain, and so do the judges.
- The current preview URL is behind Vercel Authentication.
- Production `arc-flashtap.vercel.app` builds from `main`, so merging needs the owner's OK. The alternative is turning off preview protection.

**Gateway and smart accounts:**
- Gateway accepts **ERC-1271** signatures (docs: `gateway/howtos/transfer-with-erc-1271`), so a smart account can in principle sign BurnIntents.
- Validation is an off-chain simulation, so the account must already be deployed. Modular accounts deploy lazily, on the first outbound tx.
- Unverified for passkey accounts, hence a stretch goal.

**Other:**
- This cloud session cannot reach `modular-sdk.circle.com` today. The builder needs the host allowed, or must test on the deployed site with the owner.
- The request payload (`lib/payload.js`) is tuned for the chirp: a 35-byte header plus a note of at most 24 bytes. Invoice details must **not** grow the chirp.
- Activity history: Blockscout on testnet is complete. The mainnet RPC fallback covers only a few hours, so "today" on mainnet may be partial, and the UI must say so.
- The v2 Global Constraints still apply: plain JS, Next 15 App Router, wagmi 2 / viem 2, RainbowKit 2, Tailwind 4, Vitest.

## Approaches considered

**Onboarding**
- **A. Circle Modular Wallets (passkey). Picked.**
  - For: frontend only, no backend. A Circle product, which helps the grant. Sponsored gas. Works on Arc.
  - Costs: a new dependency with a pinned viem. Passkeys are domain-bound. Recovery is limited unless a mnemonic backup is added.
- B. Circle user-controlled wallets (email OTP / social). Easiest for users, but needs a backend holding an API key and an entity secret. Too much for 17 days.
- C. Keep MetaMask / WalletConnect only. No work, but the main adoption barrier stays.

**Invoice storage**
- **A. Everything in the link. Picked.**
  - `r=` stays today's payload, so it stays chirp-compatible.
  - A separate invoice parameter carries payee name, description and due date. It is display-only.
  - Recipient and amount stay in `r=`, so editing the text cannot redirect money. The confirm screen keeps showing the full address.
- B. A backend DB of invoices. Rejected because there is no backend.

**Passkey wallet in the app**
- **A. Wrap the Modular SDK's EIP-1193 provider as a wagmi connector. Picked.**
  - Existing hooks keep working: `useAccount`, `writeContract`, `signTypedData`, balances, activity.
  - Passkey becomes one more "connect" choice.
- B. A separate path calling `sendUserOperation` directly. More control, but it duplicates the pay, deposit and request logic.
- The builder may fall back to B **for the send step only** if A cannot sponsor gas through the provider. That is a ruling, recorded in the ledger.

## The design as the user meets it

**Connect**
- The connect sheet adds **"Create wallet with passkey"** and **"Log in with passkey"** next to the existing wallets.
- Passkey wallets exist on Arc only. On a network where they are not configured, the option shows "Not available on Mainnet yet".
- After creation, a one-time card says: *"Your wallet is tied to this device's passkey (synced by iCloud/Google if enabled). Lose the passkey = lose the wallet. Keep small amounts."*
- Mnemonic recovery is a stretch goal.

**What a passkey user can do**
- Receive: request, merchant, invoice.
- Pay directly on Arc with **no gas**, since it is sponsored.
- Deposit to Gateway, but only if sponsoring works for those calls. Otherwise the option is hidden and recorded as a ruling.
- Gateway-pay from a passkey wallet is a stretch goal.

**Invoice (payee side)**
- `/request` gets a **Quick request / Invoice** toggle.
- Invoice adds: your name, "for" (about 140 characters max), and an optional due date.
- Output is a link plus a QR code. Invoices do not chirp, since this is a long-distance flow.
- A **"My invoices"** list (localStorage) shows status Waiting or Paid.
  - Paid comes only from an on-chain match. For Gateway, the exact request id; for direct, recipient + exact value + after the creation block.
  - The scan strategy is the builder's call, within RPC limits.
  - Anything unverified stays Waiting, with a "Check again" button.

**Invoice (payer side)**
- The payer opens `/pay?r=…&i=…` and sees an invoice view: from, for, amount, due, and the full recipient address.
- Then the normal source picker: Gateway chains or Arc wallet.

**Receipt**
- After paying, the payer's receipt gets **"Share receipt"**, a link to `/receipt?net=…&tx=…`.
- That page reads the tx from chain and shows the verified payer, recipient, amount, time, and whether it went via Gateway or direct. It has a print button.
- Invoice text appears only if passed along in the link, marked "from invoice".

**Merchant summary**
- `/app` (or `/merchant`) gets a **Today** card: total received today and the count, from activity data.
- **Export CSV**: date, direction, counterparty, amount, label, tx hash.
- On mainnet with the RPC fallback, it says "Last few hours only".

**Split bill:** same as v2 Task 14.

**Pitch**
- The landing hero, plus a new "Who it's for" section, tell the problem → user → solution story.
- README and demo script are updated. The demo script includes the passkey onboarding moment.

## Order and dates (17 days)

1. **Passkey wallet**, 12-15 → 12-18. Biggest risk, so first. Blocked on the owner's Circle Console setup and a stable domain.
2. **Invoice + receipt**, 12-18 → 12-20.
3. **Merchant summary + CSV**, 12-21.
4. **Split bill**, 12-22.
5. **Pitch + demo kit** (v2 Task 15, extended), 12-23 → 12-27.
6. Rehearsals 12-29 and 12-30. Fix-only after that.

If passkey is still blocked after 12-18, do steps 2–4 first and come back to it.

## Calls made after the builder check (Claude's calls, owner may override)

- **Passkey wallets are testnet-only in v3.** Mainnet shows "Not available on Mainnet yet". This avoids a paid Gas Station policy and LIVE key before the deadline. The rest of the app stays on both networks. The judges' demo runs on testnet by default.
- **Invoice matching for direct (non-Gateway) payments:**
  - Each on-chain transfer can mark **at most one** invoice/request as Paid: the oldest open one with that recipient and exact value, created before that transfer's block.
  - The UI labels it "Paid · matched by amount", with the tx link, so the payee can check it.
  - Gateway payments match the exact request id and say "Paid".
  - Split bill uses the same rule.
  - The invoice pay screen recommends Gateway ("exact match") when the payer has a Gateway balance.
- **viem upgrade** to the SDK's pinned version is the first step of the passkey task, followed by a full v2 regression check: tests, build, and headless screens.
- **Testing the passkey SDK:** the builder asks the owner to allow `modular-sdk.circle.com` in this environment. Unit tests mock the provider behind the connector. Real passkey checks happen on the deployed domain on the owner's phone.

## Left to the builder

- Exact connector wiring.
- How the passkey credential is persisted. Only the public part is stored; the private key never leaves the authenticator. With no backend, localStorage is acceptable and is recorded as a ruling.
- Invoice parameter encoding: base64url JSON or similar, with length caps.
- Scan strategy for invoice status.
- Receipt decoding: reuse `decodeMintInput` and the Transfer-log parsing from `lib/match.js`.
- CSV format details.
