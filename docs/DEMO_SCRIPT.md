# FlashTap demo script

Live app: https://arc-flashtap.vercel.app (Arc Testnet). Target length: 4 minutes.

## Stage script

**0. Opening line (15 s).**
"Getting paid in stablecoins is still hard: the payer's USDC is on the wrong chain, they have no wallet, and you can't
prove a payment arrived. FlashTap fixes that: get paid in USDC from anywhere — any chain, one tap or one sound."

**Before you start (off stage).** On phone A, open the wallet menu (avatar, top right) → **Set profile** → add a photo
and the name "Anuj Studio". Payers then see that name whether they hear the chirp, scan the QR or open the link.

**1. A judge creates a passkey wallet (45 s).**
Hand phone C to a judge on Home. "New to crypto?" → type a name → **Create wallet with passkey** → fingerprint/face.
Point out: no app, no seed phrase, Circle Modular Wallets, gas sponsored. Show the recovery note.
A brand-new wallet holds 0 USDC. To let the judge pay too, send it $1 first, or use the pre-funded backup passkey wallet.

**2. The merchant phone chirps (20 s).**
Phone A → Merchant → `$1` → note "Coffee" → **Request & chirp**. Volume up.

**3. Customer pays from Base Sepolia via Gateway (45 s).**
Phone B (browser wallet with a Gateway balance) → Pay → **Tap to listen** near phone A. Shows $1, "Coffee", the name
"Anuj Studio" and the full address. Point out: "The name is a label; the address below is what counts."
Choose the **Gateway · Base Sepolia** source → confirm. Phone A turns green: "Paid", with the settle time.
Say: "The money came from Base Sepolia through Circle Gateway and settled on Arc. The merchant screen reacts to the on-chain event."

**4. A payment link is paid from a laptop (45 s).**
Phone A → Merchant → `$2` → **Request & chirp** → share the link to the laptop.
Laptop: open the link, connect the wallet, pay. Phone A turns green: "Paid".

**5. The receipt is shared (30 s).**
On the laptop receipt screen tap **Share receipt**. Open it on the projector: "Verified on Arc", from → to, amount,
"via Circle Gateway" or "direct on Arc". Tap **Print** if asked.

**Close (15 s).** Today card on phone A: "Today: $3 from 2 payments" → **Export CSV**. "Freelancers, shops, friends: one app."

## Extra: escrow deal (90 s, if there's time)

Phone A is the freelancer, the laptop is the client.

1. Phone A → **Escrow** → **Get hired** → send the hire link to the laptop.
2. Laptop: open the link, fill in "Logo design", `$1` and the due date → **Pay into escrow** (approve, then lock).
   The deal page opens by itself. Say: "The money is locked on Arc. Neither side has it."
3. Laptop: send the deal link from the share card on the deal page. Phone A: open it → **Send work** → paste a link.
   (Fallback: reload the **Escrow** tab, then **Open** on the new deal.)
4. Laptop: **Raise a problem** → "Only one version of the logo" → **Ask AI for a fair split** → **Agree to this split**.
5. Phone A: **Agree to …%** → confirm. Both get their share. Say: "The AI only suggests. It moves no money."

If the two sides don't agree, the arbiter settles it at `/escrow/admin` (connect the arbiter wallet, pick the split,
write a reason).

## Rehearsal checklist (12-29 and 12-30)

- [ ] Gateway balance on Base Sepolia (payer wallet) **≥ 20 USDC**
- [ ] Arc Testnet USDC for gas in browser wallets **≥ 1 USDC** each
- [ ] Backup passkey wallet funded **≥ 2 USDC** on Arc Testnet
- [ ] Both phones: volume up, silent mode off, screen lock off, browser mic permission granted
- [ ] QR fallback ready (Show QR) if the room is noisy
- [ ] Laptop wallet connected to Arc Testnet; invoice link tested once
- [ ] Network toggle on **Testnet** on every device
- [ ] Theme picked per device (dark reads best on a projector; light in a bright room)
- [ ] Phone A profile set (photo + "Anuj Studio"); a test chirp shows the name on the payer phone
- [ ] Escrow: client wallet holds **≥ 2 USDC** on Arc Testnet, freelancer wallet has gas, AI suggestion answers once
- [ ] Hotspot as backup internet
- [ ] Production URL loads on all devices; hard-refresh after the last deploy

## Video shot list

1. Title card: F-bolt logo, then "Hold out your phone. Get paid." (3 s).
2. Close-up: fingerprint creates a wallet (8 s).
3. Two phones side by side: merchant chirps, payer hears and sees the merchant's name, confirm (15 s).
4. Merchant screen turns green with "Settled on Arc in N s" (5 s).
5. Screen recording: invoice created → link opened on laptop → paid (15 s).
6. My invoices list flips to Paid (4 s).
7. Receipt page "Verified on Arc", then explorer tab (8 s).
8. Split bill: 3 chips turn green one by one (8 s).
9. Today card + CSV opened in a spreadsheet (6 s).
10. End card: F-bolt logo, Circle Gateway · Bridge Kit · Modular Wallets · Arc, and the live URL (4 s).
