# FlashTap escrow invoices: design

> Plan: `docs/superpowers/plans/2026-12-24-escrow.md`

Owner-approved choices are marked **(owner)**. Choices Claude made are marked **(call)** and can be changed.

## Intent

The Request section repeats the Merchant section (both make a link, QR or chirp for an amount). What only Request
offers is the invoice. Escrow gives it a job Merchant can't do: safe payment for remote work. The client's USDC is
locked in a contract on Arc and reaches the freelancer only when the work is accepted, so neither side has to trust
the other first. Both sides are protected **(owner: "dono")**.

## Goals

- A freelancer can turn an invoice into an escrow invoice.
- A client pays it into escrow from FlashTap, on Arc.
- Both sides follow the deal on one screen and act on it: send work, release, refund, raise a problem, agree a split.
- Disputes settle without anyone's money ever getting stuck, and without an AI or a server key being able to move funds.
- Works on Arc Testnet first. Mainnet only after someone other than the author reviews the contract.

## Non-goals (first version)

- Paying into escrow from Circle Gateway (other chains). Escrow is paid from USDC already on Arc.
- Milestones, partial payments, multiple freelancers.
- Fees for FlashTap.
- Chirp for escrow invoices (invoices are remote; QR and link only, as today).

## Anti-goals (a failure even if it works)

- Funds that can be stuck forever in any state.
- Anyone other than the client and freelancer receiving funds (not the owner, not the arbiter, not the AI).
- An AI verdict moving money on its own.
- A payer who can't tell they are paying into escrow rather than straight to the freelancer.

## Approaches considered

1. **Heldby's deployed contract, users sent to the Heldby app.** Least work, but users bounce between two apps, and
   funds depend on Heldby's arbiter, whose mainnet key holds ~0.0004 USDC of gas (can't send a transaction).
2. **Heldby's deployed contract, everything inside FlashTap.** FlashTap would need the same arbiter key and a Groq key,
   and Heldby's weakness stays: after work is sent or disputed, only the client or the arbiter can move the funds.
3. **A new contract based on Heldby's (MIT), everything inside FlashTap.** Most work; fixes the stuck-funds weakness and
   lets the arbiter key be replaced. **Chosen (owner).**

## How it works for people

### Freelancer creates it

Request → Invoice → new switch **"Hold payment in escrow"**. When on, the due date is required: it is the date the
work must be sent by (it can't be in the past, as today).

**The freelancer writes the terms on-chain first (owner).** Creating an escrow invoice sends one transaction from the
freelancer's wallet: `createInvoice` stores client-facing terms (amount, brief = the invoice "for" text, due date) and
returns a deal id. Browser wallet pays ~$0.01 gas; passkey wallet is sponsored. The link and QR carry the network and
the deal id, and the screen reads the terms from the contract, so nobody can change the amount, brief or due date
after the fact, and no one else can claim the invoice. A deal can be funded **once**; a second payment is refused by
the contract and the screen shows "Already paid into escrow". The freelancer can cancel an unfunded invoice.

### Client pays into escrow

The client calls `fund(id)`, which locks exactly the stored amount and records the client as the payer (any wallet
may fund; the first one becomes the client). The pay screen shows the invoice and a clear notice: "Your USDC is locked on Arc. It reaches <name> only when you
release it, or as the rules below say." The rules are summed up in three lines, with a link to read them all.
Pay from: Arc wallet (browser wallet or passkey wallet). Gateway sources are hidden for escrow invoices **(call)**.

- Browser wallet: two signatures, approve then lock **(call; one-signature permits can come later)**.
- Passkey wallet: approve and lock in one user operation if the connector can send a batch; today the connector only
  sends one call per `eth_sendTransaction` (`lib/passkeyConnector.js`), so the builder adds batch support or falls
  back to two operations **(builder)**.

### One escrow screen for both sides

Reached from the invoice link and from **My invoices**. It reads everything from contract state (no log scans),
shows a timeline (Locked → Work sent → Paid / Refunded / Split) and only the buttons the viewer may use now:

| State | Freelancer can | Client can | Anyone can |
|---|---|---|---|
| Locked, before due date | Send work (link or text), Refund client | Release | |
| Locked, after due date, no work | Refund client | Release, Get refund | Refund client |
| Work sent, review window open | Refund client | Release, Raise a problem | |
| Work sent, review window over, no problem raised | Claim payment, Refund client | Release | |
| Problem raised | Propose a split, Accept the other's split, Refund client | Release, Propose a split, Accept the other's split | |
| Problem raised, arbiter window over | (as above) | (as above) | Split 50/50 |

The arbiter (the owner) can settle any deal with a problem raised, from the moment it is raised until it is settled.

### Settling a problem **(owner)**

1. The client raises a problem with a reason.
2. FlashTap's AI reads the brief (invoice "for" text), the work sent and the reason, and shows both sides a suggested
   split with its reasoning. The suggestion lives on screen only; it is not written on-chain and moves nothing.
3. Either side taps **Agree to this split**, which proposes it on-chain. When the other side accepts the same split,
   the contract pays out. Either side can also propose a split of their own.
4. If they don't agree, the owner decides as arbiter from an admin screen (sees brief, work, reason, AI suggestion,
   any proposals; picks a split and writes a short reason).
5. If the owner hasn't decided **14 days** after the problem was raised, anyone can split it 50/50 **(owner)**.

## The contract (FlashTapEscrow)

Based on HeldbyEscrow v2 (`anshxft/heldby`, `contracts/src/HeldbyEscrow.sol`, MIT, the owner's team). Same strengths
kept: state readable in one call, funds only ever split between the deal's two parties, SafeERC20, ReentrancyGuard.

Changes from Heldby:

- **No arbiter needed for the happy path or for silence.** After the review window the freelancer claims the payment
  themself. Heldby needed the arbiter here.
- **Mutual split.** `proposeSplit(id, freelancerBps)` by either party; `acceptSplit(id, freelancerBps)` by the other
  party with the same value pays out. A new proposal replaces the proposer's old one.
- **Only the client raises a problem**, only while the review window is open. (In Heldby the freelancer could dispute
  at once and skip the client's review.)
- **Arbiter fallback with a timeout.** The arbiter may settle a disputed deal at any split; after `ARBITER_WINDOW`
  (14 days) from the dispute, anyone may settle it at 50/50.
- **Replaceable arbiter.** An owner may set a new arbiter address (event emitted). The owner can never move funds.
  Ownership can be handed over (two-step) **(call)**.
- **Freelancer may refund the client** in any unsettled state (Heldby: only before work was sent) **(call)**.
- **Client may release** in any unsettled state, as in Heldby.
- **Two-step creation (owner):** `createInvoice(amount, dueDate, terms)` by the freelancer, then `fund(id)` by the
  client. Unfunded invoices can be cancelled by the freelancer; funding after the due date is refused. The due-date
  check moves to `createInvoice`. The link carries the deal id instead of a request id **(call)**.
- Text kept short and public: the brief, the work link and the problem reason are stored on-chain and are public. The
  UI says so before anyone types.

Constants **(call)**: review window 3 days (Heldby: 24 h; 3 days suits freelance work across time zones),
arbiter window 14 days **(owner)**, terms ≤ 280 bytes, work and reason ≤ 500 bytes, amount > 0, due date in the future
and at most 365 days ahead.

Every path ends in exactly one of Released, Refunded, Split; in each, the deal's whole amount leaves the contract to
the client and/or freelancer, and nothing else does.

## AI suggestion

A server route in FlashTap reads the deal from the contract (never trusting text sent by the browser), fetches the
work link with the same protections Heldby uses (no private or local hosts on any redirect, size cap), and asks a
model for `{freelancerBps, reason}`. The answer is shown, never sent on-chain by the server. The server holds a model
API key but **no wallet key**. Model and provider are the builder's choice (Heldby used Groq `openai/gpt-oss-120b`);
the owner adds the key in Vercel. Without a key the screen offers proposals without a suggestion.

## Admin (arbiter) screen

Visible only when the connected wallet is the contract's arbiter. Lists deals with a problem raised, oldest first,
with time left before the 50/50 fallback. Settling is the owner's own wallet transaction.

## Testing and release

- Foundry tests for every row of the table above, every time limit edge (just before / just after), wrong callers,
  double actions, and a fuzz test that the contract's USDC balance always equals the sum of open deals.
- Vitest for the app's state-to-buttons logic and link format; browser checks of the screens on Arc Testnet with the
  test wallet mock; one real end-to-end deal on testnet by the owner (two wallets).
- Deploy to Arc Testnet from the owner's **browser wallet** (0x900f…D601), through a deploy page that never sees a
  private key **(owner)**. That wallet starts as both owner and arbiter; the arbiter can be changed later. The admin
  screen therefore only needs ordinary wallet transactions, not passkey user operations.
- Mainnet stays off until an outside review; the UI hides the escrow switch on mainnet until then.
- /stats counts escrow money that reaches the freelancer, as "Escrow": a release, a claim after the review window, or
  the freelancer's share of a split. Refunds are not counted **(call)**. The app that sends the payout transaction
  reports it; the server recognises it by the escrow contract's payout events.

## Left to the builder

File layout, contract function names beyond those above, how the passkey batch is done, how deal ids are indexed for
"My invoices", the AI prompt, and the screen layout within the existing FlashTap style.
