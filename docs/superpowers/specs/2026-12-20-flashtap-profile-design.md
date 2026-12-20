# FlashTap profile — design (short)

**Intent.** People want to set their own photo and name so the app feels like theirs and payers know who they are paying. Owner approved the "middle path": 2026-12-20.

**Goals**
- A Profile screen: pick a photo (from gallery/camera) and a display name. Saved on this phone only (localStorage), no server.
- Your photo shows in the header (wallet button avatar) and on Home ("Hi, <name>" card with Edit).
- Your name travels with your requests: quick request / merchant / split links carry `n=<name>`; the invoice form starts with your name.
- The payer sees the name plus an avatar generated from the address (identicon), always next to the full address. Photos never leave the phone.

**Non-goals.** No server, no photo sharing, no name in the chirp (payload is too small), no verification of names.

**Anti-goals.** A name that lets someone impersonate: the payer screen must keep the address as the source of truth and label the name as set by the requester.

**Approaches.** (1) Local profile + name in link + identicon — picked: no server, no cost, trust kept. (2) Server-stored public profile — rejected: cost, moderation, impersonation. (3) Local only, payer sees nothing — rejected: payer gets no benefit.

**Builder's calls.** Photo is center-cropped and re-encoded to 128×128 JPEG before saving (~5–15 KB); names are trimmed, control characters removed, max 40 characters; identicon is a 5×5 mirrored grid coloured from the address hash.
