# Escrow: Client Creates and Pays Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The client creates an escrow deal and locks the USDC in one step; everything after funding stays as it is.

**Architecture:** `FlashTapEscrow` swaps `createInvoice`/`cancel`/`fund` for `createDeal`, is redeployed by the owner,
and the app's Escrow tab gets "Hire & pay" (client) and "Get hired" (freelancer hire link). The deal page loses the
unpaid state. Storage layout, `getDeal`, every later function and every event after funding are unchanged, so the
AI route, arbiter screen and `/stats` need no change.

**Tech Stack:** Foundry (solc 0.8.30, OpenZeppelin 5.1.0 vendored), Next.js 15, wagmi 2 / viem 2, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-24-escrow-client-creates-design.md` (a change to
`docs/superpowers/specs/2026-12-24-escrow-design.md`, which still governs everything this plan doesn't touch).

## Global Constraints

- **Arc Testnet only.** Where `NETWORKS[net].escrow` is null (mainnet) the Escrow tab and pages show
  "Escrow is on Arc Testnet only for now". Nothing calls a contract there.
- **Contract constants (unchanged):** `REVIEW_WINDOW = 3 days`, `ARBITER_WINDOW = 14 days`, `BPS = 10_000`; terms
  1–280 bytes; work and reason 1–500 bytes; amount > 0; due date > now and ≤ now + 365 days.
- **Who can get money:** funds only ever go to the deal's client and freelancer. The owner can change the arbiter but
  never move funds.
- **`Status` enum order stays** `None, Open, Funded, Submitted, Disputed, Released, Refunded, Split, Cancelled`
  (Open and Cancelled unused) so `lib/escrow.js` STATUS, stats and the AI route keep working.
- **Public-text notice** above the brief field: "This is stored on Arc and is public."
- **Hire link:** `/request?hire=<address>&n=<name>`. The name is a label set by the link's maker; the full address is
  always shown and is what counts.
- **App rules:** no `setState` directly in an effect body, no ref reads during render; plain JS; Tailwind CSS-var
  tokens; tests in `lib/**/*.test.js`.
- **Commit trailer:** every commit ends with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and
  `Claude-Session: https://claude.ai/code/session_01Ge5DBbVfx8LWUpD8XVD3Qk`.

## Review Focus

1. A pasted freelancer address with spaces, wrong length or the client's own address → a clear inline message and
   the pay button stays off (Task 3 `parseFreelancer` tests).
2. A hire link with a missing, malformed or zero address → the plain Hire & pay form, no crash; a tampered name is
   shown only as a label beside the full address (Task 3 `hireFromUrl` tests).
3. Approve succeeds but the create step fails or is rejected → the next press skips approve, and the message says no
   USDC was locked (Task 3 `escrowError` test; Task 4 browser check).
4. A client with less USDC than the amount → "You need $X USDC" and the button off, before any wallet prompt
   (Task 4 browser check).
5. One passkey transaction carrying other wallets' operations → the deal id comes only from a `DealCreated` log of
   the escrow contract whose client is this wallet (Task 4 `dealIdFromLogs` test).

---

### Task 1: Contract `createDeal`

**Files:**
- Modify: `contracts/src/FlashTapEscrow.sol`, `contracts/test/FlashTapEscrow.t.sol`,
  `contracts/test/FlashTapEscrow.invariant.t.sol`
- Regenerate: `lib/escrowAbi.js`, `lib/escrowBytecode.js` (`npm run escrow:export`)

**Interfaces:**
- Produces: `createDeal(address freelancer, uint96 amount, uint40 dueDate, string terms) returns (uint256 id)`;
  event `DealCreated(uint256 indexed id, address indexed client, address indexed freelancer, uint256 amount, uint256 dueDate, string terms)`.
  Removed: `createInvoice`, `cancel`, `fund`, events `InvoiceCreated`, `Cancelled`, `Funded`.

- [ ] **Step 1: Rewrite the creation tests first.** Replace every `createInvoice`+`fund` setup helper with one
  `createDeal` helper (client approves, then creates). New tests:
  - `test_createDeal_locksFundsAndStartsFunded`: status Funded, `client == msg.sender`, contract holds `amount`,
    `dealsOf(client)` and `dealsOf(freelancer)` both list the id, `DealCreated` emitted with all fields.
  - `test_createDeal_revertsOnBadParams`: zero freelancer, freelancer == caller, amount 0, due date ≤ now,
    due date > now + 365 days, terms empty, terms 281 bytes → `InvalidParams`.
  - `test_createDeal_revertsWithoutAllowance`: `ERC20InsufficientAllowance`.
  - Delete the cancel/fund/Open tests. Keep every later-state test (submit, release, claim, refund, dispute,
    proposeSplit, resolve, fallbackSplit, setArbiter) with the new helper. The invariant handler creates deals with
    `createDeal` from random clients.
- [ ] **Step 2:** `cd contracts && ~/.foundry/bin/forge test` → Expected: compile FAIL (`createDeal` not found).
- [ ] **Step 3:** Implement `createDeal` in `FlashTapEscrow.sol`; remove `createInvoice`, `cancel`, `fund` and their
  events. Effects before the `safeTransferFrom`, `nonReentrant`.
- [ ] **Step 4:** `forge test` → Expected: all pass. Then `npm run escrow:export && npx vitest run && npm run lint`
  → Expected: pass (app code still compiles; `lib/chains.js` keeps the old address until Task 2).
- [ ] **Step 5:** Commit `feat(contract): client creates and funds a deal in one call`.

### Task 2: Owner redeploys (controller + owner)

**Files:** Modify `lib/chains.js` (testnet `escrow`), `lib/chains.test.js` if it pins the address.

- [ ] **Step 1:** Controller pushes and fast-forwards `main`, waits for Vercel READY.
- [ ] **Step 2:** Owner opens `/escrow/deploy` on Arc Testnet with wallet 0x900f…D601 and deploys; sends the address.
- [ ] **Step 3:** Controller verifies on-chain: `owner()` = `arbiter()` = 0x900f36953fc102c5233dFF03DcB4bDA4D6b2D601,
  `usdc()` = 0x3600…0000, `dealCount()` = 0, runtime code matches the local build except the immutable slots.
- [ ] **Step 4:** Set the address, `npx vitest run`, commit `feat: new testnet escrow address`.

### Task 3: Pure rules for the new flow

**Files:** Modify `lib/escrow.js`, `lib/escrow.test.js`, `lib/escrowError.js`, `lib/escrowError.test.js` (create if absent).

**Interfaces:**
- Produces:
  - `parseFreelancer(text: string, me: string | undefined) → { ok: true, address } | { ok: false, error }`; errors:
    `"Paste the freelancer's wallet address (0x…)."`, `"That's your own address. Use the freelancer's."`.
    Trims; checksums with `getAddress`; rejects the zero address with the first message.
  - `hireUrl({ address, name, origin = "" }) → string` and `hireFromUrl(searchParams) → { address, name } | null`.
    `name` is cut to 40 characters.
  - `escrowActions` no longer returns `cancel` or `fund`.
  - `escrowError(e, "create")`: `TooLate` / `InvalidParams` → `"That doesn't fit the rules: brief 1–280 bytes, due date within 364 days."`;
    a reverted or unconfirmed create says `"The transaction failed on Arc. No USDC was locked."`
    (test: a `Transaction reverted` error with action `"create"` gives that line).
- [ ] **Step 1: Failing tests:** `parseFreelancer` (padded valid address → ok and checksummed; `"0x123"` → first
  error; own address in other case → second error; zero address → first error); `hireUrl`/`hireFromUrl` round trip;
  `hireFromUrl` with missing, malformed and zero `hire` → null; a 60-character `n` → 40; `escrowActions` on an Open
  deal → `[]`.
- [ ] **Step 2:** `npx vitest run lib/escrow.test.js lib/escrowError.test.js` → Expected: FAIL.
- [ ] **Step 3:** Implement. Drop `cancel`/`fund` from `escrowActions`; keep `nextFundStep` (Task 4 uses it).
- [ ] **Step 4:** Same command → Expected: PASS; full `npx vitest run` → PASS.
- [ ] **Step 5:** Commit `feat: escrow rules for client-created deals`.

### Task 4: Escrow tab — Hire & pay, Get hired

**Files:**
- Modify: `app/request/page.js`, `hooks/useCreateEscrow.js`
- Create: `components/escrow/HireLink.jsx`
- Test: `lib/escrow.test.js` (`dealIdFromLogs`)

**Interfaces:**
- Consumes: Task 1 `createDeal`/`DealCreated`; Task 3 `parseFreelancer`, `hireUrl`, `hireFromUrl`, `nextFundStep`,
  `escrowError`.
- Produces: `useCreateEscrow()` → `async ({ freelancer, amount, dueDate, terms, onProgress }) → id`;
  `dealIdFromLogs(logs, { escrow, client }) → number | null` in `lib/escrow.js`.

- [ ] **Step 1: Failing test** `dealIdFromLogs`: picks the `DealCreated` log from `escrow` whose `client` is this
  wallet; ignores a `DealCreated` from another address and one with another client; none → null.
- [ ] **Step 2:** Run it → FAIL. **Step 3:** Implement it.
- [ ] **Step 4:** `useCreateEscrow`: read allowance; calls = `[approve(escrow, amount)]` when
  `nextFundStep(...) === "approve"`, then `createDeal`; send through `sendCalls` (passkey: one batch; browser wallet:
  two prompts, report `onProgress({ step, total })`). Keep the existing "Sent, but couldn't confirm it…" handling.
- [ ] **Step 5:** Escrow tab: a two-option switch **Hire & pay** / **Get hired** (default Hire & pay; a hire link
  opens Hire & pay).
  - Hire & pay: if the URL has a hire link, show the freelancer's Avatar, name and full address with "Change";
    otherwise a "Freelancer's wallet address" field (`parseFreelancer` message inline). Then amount, the public
    notice, "Work to be done" (TermsCount), due date. Show "You need $X USDC" and disable when the balance is short.
    Button: "Pay into escrow · $X" ("Lock USDC · $X" when allowance already covers it), with the 2-step progress for
    browser wallets. On success go to the deal page (`escrowUrl`) — that page already has share/copy.
  - Get hired: "Your hire link" built with `hireUrl` from the connected address and profile name, shown with
    `RequestCard` (QR + copy/share), and the line "Send this to your client. They fill in the work and pay into
    escrow."
  - Keep the mainnet notice and the Escrow list (`InvoiceList`).
- [ ] **Step 6:** `npx vitest run && npm run lint && npm run build` → PASS. Browser check (mock wallet, stubbed RPC
  as in earlier tasks): typed address errors; own address refused; hire link prefill; short balance; button label
  switches approve/lock; Get hired shows the link.
- [ ] **Step 7:** Commit `feat: client creates escrow deals from the Escrow tab`.

### Task 5: Deal page without the unpaid state

**Files:** Modify `components/escrow/EscrowActions.jsx`, `hooks/useEscrowSend.js`, `components/EscrowDeal.jsx`,
`components/escrow/EscrowTimeline.jsx`, `lib/escrow.js` (`timeline`) and their tests.

- [ ] **Step 1: Failing test:** `timeline` for a new deal starts at "Paid into escrow" with no "Invoice created" step.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Remove fund/cancel code paths (allowance read, LABEL/CONFIRM entries,
  `FUNCTION.cancel/fund`, `callsFor` approve branch) and Open-state copy; an Open or Cancelled status (old data) shows
  only its label.
- [ ] **Step 4:** `npx vitest run && npm run lint && npm run build` → PASS; browser check of a stubbed Funded deal for
  client, freelancer and stranger.
- [ ] **Step 5:** Commit `refactor: deal page starts at paid`.

### Task 6: Docs, release, owner test

**Files:** Modify `README.md` (escrow section and rules table), `docs/DEMO_SCRIPT.md`, `app/demo/page.js`,
`app/privacy/page.js` if it describes who writes the brief.

- [ ] **Step 1:** Rewrite the escrow flow text: client creates and pays; freelancer shares a hire link; remove the
  "Not yet paid" row and Cancel. Address = the Task 2 address.
- [ ] **Step 2:** `npx vitest run && npm run lint && npm run build && (cd contracts && ~/.foundry/bin/forge test)` →
  PASS. Commit `docs: client-created escrow`.
- [ ] **Step 3:** Controller pushes, fast-forwards `main`, waits for Vercel READY; owner runs the two-wallet test.
