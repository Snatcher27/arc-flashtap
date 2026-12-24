# FlashTap

**Get paid in USDC from anywhere — any chain, one tap or one sound, settled in seconds.**

Live: **https://arc-flashtap.vercel.app** · Try it with no wallet: [/try](https://arc-flashtap.vercel.app/try) · Usage: [/stats](https://arc-flashtap.vercel.app/stats) · Demo guide: [/demo](https://arc-flashtap.vercel.app/demo) ·
Privacy: [/privacy](https://arc-flashtap.vercel.app/privacy)

## The problem

- **Freelancers paid from abroad** wait days for international wires and lose money to fees and FX spreads.
- **Shops and event stalls** pay for card terminals, and crypto QR codes confuse customers ("which chain? which token?").
- **Friends splitting a bill** end up chasing each other for their share.

Stablecoins fix the money part, but getting paid is still hard: the payer holds USDC on the wrong chain, has no wallet,
or the receiver has no way to prove a payment arrived.

## What FlashTap does

| For | How |
| --- | --- |
| Anyone in the room | **Sound Pay**: the merchant's phone chirps the request; the payer's phone hears it, shows the full address and amount, and pays. QR and link as fallback. |
| Payers on any chain | **Circle Gateway**: one USDC balance across Base, Avalanche and Arc. Pay from any of them; it arrives on Arc in seconds. |
| People new to crypto | **Passkey wallet** (Circle Modular Wallets): create a wallet with a fingerprint or face, no seed phrase, gas sponsored on Arc Testnet. |
| Freelancers | **Invoices** as links (name, what for, due date), a **My invoices** list that turns Paid from on-chain events, and **verified receipts** anyone can check. |
| Shops | **Merchant mode** with a live Paid screen, a **Today** summary and **CSV export**. |
| Friends | **Split bill**: one request per person, shares turn green as each friend pays. |
| Topping up | **Circle Bridge Kit**: move USDC from Ethereum to Arc in a couple of taps. |
| Being recognised | **Profile**: set a photo and a name from the wallet menu. The name travels in your request links, QR codes and sound chirps (first 16 bytes) so payers see who they pay; the photo stays on your phone. Without a profile, payers see a colour pattern made from your address. |

Works on **Arc Testnet and Arc Mainnet** (passkey wallets are Testnet only for now).

## Circle and Arc products, and where they live

| Product | Used for | Code |
| --- | --- | --- |
| Circle Gateway | Cross-chain pay (burn intent → attestation → `gatewayMint` on Arc), deposits, balances | `lib/gateway.js`, `hooks/usePay.js`, `components/DepositCard.jsx` |
| Circle Bridge Kit | Ethereum → Arc top-up | `hooks/useBridge.js`, `lib/bridge.js` |
| Circle Modular Wallets | Passkey smart accounts, gasless user operations | `lib/passkeyConnector.js`, `lib/passkey.js` |
| Arc | Settlement in USDC; USDC as gas | `lib/chains.js` |

## How "Paid" works (no backend)

Everything runs in the browser. A payment counts only when it is on Arc:

- **Gateway mints** carry the request id inside the attestation salt, so they match their request exactly ("Paid").
- **Direct transfers** made in FlashTap carry a tag after the transfer calldata: `FLTP` + the 4-byte request id
  (`lib/tag.js`), so they match their request exactly too. Untagged transfers (other wallets, older payments) match by
  recipient and exact amount; one settles **at most one** open request, the oldest created before it
  ("Paid · matched by amount"). See `lib/assign.js`.
- **No double pay:** when a request is opened from a shared link, the pay screen first looks for a Gateway mint or
  tagged transfer of this exact request and shows "Already paid" with the receipt instead (`findPaid` in
  `lib/match.js`). Links carry the Arc block they were made at (`b=`), so the check scans forward from there for about
  a week (Arc Testnet makes ~2 blocks a second); older links without `b=` get the last ~200k blocks (about a day). Requests heard by chirp or scanned in the app come from the
  merchant's live screen, so they skip the check and show Pay at once.
  Arc's public RPC rejects bursts ("Request exceeds defined limit"), so the check runs two spans at a time and retries
  a failed span; if it still can't check, the screen says so, offers **Check again**, and Pay becomes **Pay anyway**.
- **Receipts** (`/receipt?net=…&tx=…`) are rebuilt from the transaction itself (`lib/receipt.js`); a link to anything
  that is not a USDC payment shows "Not a FlashTap payment". Invoice text in a link is labelled "not on-chain".

```
 Merchant phone                         Payer phone / laptop
 ──────────────                         ───────────────────
 request {to, amount, id, note}
   ├─ chirp (ggwave) ───────────────▶  hear / scan QR / open link
   ├─ QR / link (+ invoice i=)                │
   │                                          ▼
   │                        Arc wallet ── USDC transfer ──┐
   │                        Gateway  ── burn intent → Circle API → attestation → gatewayMint ─┐
   │                        Passkey  ── user op (gas sponsored) ───────────────────────────────┤
   ▼                                                                                           ▼
 watch Arc logs (Transfer, AttestationUsed) ──▶ assignPayments ──▶ Paid ──▶ verified receipt
```

## Look and feel

- **Dark and light themes** with a toggle in the header; the first visit follows the phone's setting.
- Lime-on-black palette; every colour is a token in `lib/theme.js` and `app/globals.css`, and `lib/theme.test.js`
  checks that text stays readable (WCAG contrast) in both themes.
- Motion (screen entry, Paid burst, sound waves) is CSS only and switches off when the phone asks for reduced motion.
- The F-bolt logo lives in `components/ui/Logo.jsx`. Favicon, app icons, and X profile and banner images are in
  `public/brand/` and `app/`.

## Privacy

FlashTap has no accounts, no cookies and no analytics. Settings, requests, invoices and your profile are stored on
your phone. Only the profile name leaves the phone, inside the links you share. The one server piece is a public
payment counter: after a payment, the app sends its transaction hash and whether it started from a sound, QR code or
link; the server reads that transaction on Arc and counts it on [/stats](https://arc-flashtap.vercel.app/stats) only if
it is a FlashTap-tagged USDC transfer or a Circle Gateway mint. It is stored in Upstash Redis (`KV_REST_API_URL`,
`KV_REST_API_TOKEN`, set by Vercel's Upstash integration); without them the page says so and payments still work.
When an escrow has a problem raised, either side can press "Ask AI for a fair split": the server reads the deal from
the contract, fetches the work link if there is one (https only, public hosts only, size and time capped) and sends the
brief, the work and the reason, all already public on Arc, to Anthropic's Claude for a suggested split. The suggestion
is only shown on screen; the server has no wallet key and never sends it on-chain. If the work link can't be read, the
suggestion goes ahead without it. With Upstash set up, calls are limited to 5 per deal per hour and 50 per network per
UTC day. Without Upstash there is no cap on the API key's use.
The full page is at [/privacy](https://arc-flashtap.vercel.app/privacy).

## Run it locally

```bash
cp .env.example .env.local   # fill in both keys
npm install
npm run dev
```

- `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID`: a WalletConnect / Reown project id.
- `NEXT_PUBLIC_CIRCLE_CLIENT_KEY`: a Circle Modular Wallets client key. Passkeys only work on the domain the key allows;
  without a key the passkey option is hidden.
- `ANTHROPIC_API_KEY` (optional, server only): a Claude API key for the escrow split suggestion. Without it the
  suggestion says it isn't available yet and split proposals still work.

Checks: `npm test` (Vitest), `npm run lint`, `npm run build`.

Contracts: `cd contracts && forge test` (Foundry; forge-std and OpenZeppelin are vendored in `contracts/lib`).
`FlashTapEscrow.sol` is based on HeldbyEscrow (github.com/anshxft/heldby, MIT).

## Known limits

- Passkey wallets: Arc Testnet only; they pay directly on Arc (no Gateway pay or Bridge yet).
- Lose the passkey, lose the wallet. Keep small amounts.
- Passkey gas is sponsored by Circle's paymaster. If Circle refuses ("sponsorship is not enabled", seen on Arc Testnet
  with the default policy active), the payment is retried once unsponsored and the wallet pays about $0.01 in USDC.
- My invoices checks the last ~200k blocks; older invoices show Waiting.
- A paid link can't be switched off on-chain: anyone can still send USDC to the address from another wallet.
  FlashTap's own pay screen refuses it ("Already paid"), but only for links, only for Gateway or tagged payments, and only within about a week of the link being made
  (about a day for links made before `b=` existed).
- Native-USDC sends from other wallets on Arc log from a system address and are not matched; ERC-20 USDC transfers are.
- On Mainnet the activity feed reads recent RPC logs only ("Last few hours only").
- The name in a request link is set by whoever made the link. The pay screen says so; the address is what counts.
- Profile photo and name live in this browser only; a new phone or a cleared browser starts without them.

Demo script for judges: [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md).
