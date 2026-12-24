# Escrow: the client creates and pays in one step

Change to [2026-12-24-escrow-design.md](2026-12-24-escrow-design.md). Owner's words: "Client deal banata hai aur
usi waqt paisa lock karta hai … Sirf deal banane ka tareeka badlo, baki sab same rakhna."

Plan: [2026-12-24-escrow-client-creates.md](../plans/2026-12-24-escrow-client-creates.md)

## Intent

Today the freelancer writes an invoice on Arc and the client pays it later. The owner wants the Heldby order: the
client creates the deal and locks the USDC at the same moment. Nothing exists on Arc until money is locked.

## What changes

- **Contract.** `createInvoice`, `cancel` and `fund` are replaced by one function:
  `createDeal(address freelancer, uint96 amount, uint40 dueDate, string terms) returns (uint256 id)`.
  The caller becomes the client, the USDC is pulled in the same call (approve first), the deal starts as Funded.
  Checks: freelancer not zero and not the caller; amount > 0; due date in the future and at most 365 days out;
  terms 1–280 bytes. Event `DealCreated(id, client, freelancer, amount, dueDate, terms)`.
- **Redeploy.** The contract cannot be changed in place. The owner deploys the new one from `/escrow/deploy` with the
  same wallet (owner = arbiter); `lib/chains.js` gets the new testnet address. The old contract holds only test deals
  and is dropped from the app.
- **Escrow tab** gets two choices:
  - **Hire & pay** (client): freelancer's address, amount, work brief (public), due date → **Pay into escrow**
    (approve if needed, then create; passkey wallets do both in one batch). Then it opens the deal page, with a link
    to send the freelancer.
  - **Get hired** (freelancer): **Hire link** with their address and name, as a link and QR. Opening it lands on
    Hire & pay with the freelancer filled in, showing their name and full address.
- **Deal page.** The "not yet paid" state, Pay into escrow and Cancel go away; every deal starts paid.

## What stays the same

Send work by the due date; 3-day review; Release, or Claim after 3 quiet days; freelancer refund at any time; anyone
refunds after the due date if no work was sent; client raises a problem within 3 days; AI suggestion; both agree;
owner rules as arbiter; 50/50 after 14 days; owner can change the arbiter but never move money; testnet only;
`/stats` escrow payouts; AI limits.

## Approaches considered

1. **Client creates and pays in one call (chosen)** — what the owner asked for; no unpaid deals on chain.
2. Keep the freelancer invoice and add client-created deals beside it — two ways to start is the complexity the owner
   just removed.
3. Client types the freelancer's address only — works, but a typo sends a deal to a stranger; the hire link avoids
   typing (typing stays possible).

## Builder's calls

- Keep the `Status` enum order (Open and Cancelled stay, unused) so the app's status mapping, stats and AI route keep
  working unchanged.
- The arbiter may still be a party to a deal (unchanged; a mainnet item).
- Hire link format: `/request?hire=<address>&n=<name>`; the name is a label set by the link's maker, the address is
  what counts (same rule as payment links).
