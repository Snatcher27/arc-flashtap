# FlashTap redesign: PixelForce-style look, 3D landing, light motion in the app

Date: 2026-12-24 · Owner asked for it in chat:
"UI ko bilkul iske jaisa bana do [https://pixelforce.com/] ham hamari theme me 3d chizo ka use kro blender or animated
cards ka use kro or three js ka use kro or animation bhi iske jaisa kro".
Owner choices: "3D sirf landing page pe lagao aur thoda bahot halka halka poori app me", then
"Joh tumne suggest kara hai woh karo" (approach A + 1 below, plus the 3D coin on the paid screen).

This replaces the palette and the default theme of `2026-12-20-flashtap-reskin-design.md` and the look of
`2026-12-14-landing-design.md`. Everything else in those documents still holds.

## Intent
The owner wants FlashTap to look like a polished product studio site: the style of pixelforce.com, in FlashTap's
own lime-and-black colours, with real 3D on the landing page. People who open the app on a phone must still get
a fast, plain payment flow.

## What the reference looks like (seen on 2026-12-24)
- Light cream page (`#FEFDFC`), near-black text, some full-width black sections with a faint square grid.
- A lime-yellow highlighter block behind one or two words of a heading; some heading words in italic.
- Display font "Anybody" (wide, heavy) for headings, "Inter" for text.
- Hero: a fanned stack of tilted cards (photo cards and black cards with ✓ checklists), a row of big numbers
  under the text, a strip of partner logos.
- Black cards with small uppercase labels and lime buttons; list rows with a square → button at the right end;
  numbered phases (big faint numerals); FAQ accordion with round + buttons.
- Motion: elements fade and rise as they scroll in; card carousels slide. No 3D or WebGL at all.

## Goals
1. **Theme.** Light cream is the default when the user hasn't picked one; the sun/moon toggle stays and dark mode
   is restyled to match. Black "contrast" sections with a faint grid appear in both themes. FlashTap lime
   (`#C6F432`) stays the brand colour: primary buttons are lime with black text in both themes, the highlighter
   is lime behind black text. Text links in light mode use a dark green that passes contrast.
2. **Type.** "Anybody" for headings (with an italic emphasis style for chosen words), "Inter" for everything else,
   both self-hosted through `next/font`.
3. **Shared pieces.** A `Highlight` mark for heading words; restyled `Card` and `Button` (lime primary, outlined
   secondary with →); a list row with a square → button; a black section with grid; a `Reveal` wrapper (fade and
   rise on scroll in); a `Tilt` wrapper (card leans up to ~6° toward the pointer); an FAQ accordion.
4. **Landing page (`/`).** Same content and claims as today, new layout:
   - Hero: Anybody heading with a lime highlight, the existing text, Open app / Hear a payment buttons, the real
     PROOF numbers and LiveStats in a big-number row, and on the right a **3D scene**: a glossy black FlashTap tap
     card with the lime bolt, and coins that orbit it; the scene turns slowly, leans toward the pointer and moves
     with scroll; lime rim light.
   - A fanned, auto-cycling stack of FlashTap product cards (Tap to pay, Escrow, Split, Merchant) styled like the
     reference's hero cards, built from our own screenshots or drawn UI, not their photos.
   - Problem, steps, audiences, stack and trust sections restyled with the shared pieces; "How it works" as numbered
     phases on a black grid section; a short FAQ built from facts already on the page and in the README.
5. **3D build.** The models (tap card, coin) are made in Blender from a Python script committed to the repo, exported
   to `.glb` (target under 300 KB total), plus a still render used as the fallback picture. The page shows them with
   three.js through react-three-fiber (v8, React 18) and drei. The 3D code loads only on `/`, after the page has
   shown its text; nothing from three.js is in the bundle of any other route.
6. **Fallbacks.** The still render replaces the 3D scene when: `prefers-reduced-motion`, no WebGL, Save-Data, or a
   low-end device (few CPU cores or little memory). The page never waits on the 3D to be usable.
7. **App screens (light touch).** Every screen gets the new theme, fonts, cards, buttons and highlight. Cards and
   lists `Reveal` on scroll; the balance card and the escrow deal card `Tilt` with the pointer (fine pointers only;
   a slight press-in on touch). No three.js in the app.
8. **Paid moment.** When a payment completes (`PaidOverlay`), the 3D coin spins once (about a second) over the
   existing check mark. It loads only at that moment and is skipped under the same fallback rules; the check mark
   and receipt never wait for it.

## Non-goals
- No change to flows, logic, payments, contract calls, routes or the text of any screen (landing wording may be
  trimmed or regrouped, but claims stay as they are).
- No copying of PixelForce's text, photos, logo, icons or page structure one-to-one; we take the style only.
- No partner-logo strip, awards or testimonials: FlashTap has none, and the landing spec forbids fake ones.
- No 3D inside the app beyond the paid coin.

## Anti-goals
- A slower pay flow: `/pay`, `/merchant`, `/request` must not grow by more than a few KB of JS.
- Broken flows the owner already tested on a phone (passkey, Gateway pay, merchant, escrow, receipt).
- Low contrast in either theme; motion that can't be turned off; layout jumps when fonts or 3D load.

## Constraints
- Next 15, React 18, Tailwind 4 `@theme` tokens, plain JS; lint rules (no setState directly in an effect body, no
  ref reads during render).
- QR codes and the printed receipt keep a white background.
- New npm dependencies allowed: `three`, `@react-three/fiber@8`, `@react-three/drei` (v9, React 18 line). Blender
  runs only on the build machine (the `bpy` package or the Blender app); its output files are committed.
- Work lands on `claude/flashtap-v2`; the owner looks at the Vercel preview of that branch before it goes to `main`.
- No deadline (owner: there is no submission deadline). Claude's call: still ship in stages that are each safe on
  their own (1. theme, fonts and shared pieces on every screen; 2. landing layout; 3. 3D scene; 4. paid coin), so
  the owner can check each on a phone before the next.

## Approaches
**3D on the landing page**
- **A. three.js + Blender (picked).** Own models from a committed Blender script, shown with react-three-fiber;
  full control over shape, light and motion; about 200 KB extra JS, on `/` only, loaded after first paint.
- B. Spline embed: easy to design, but needs a Spline account and their runtime and hosting; less control.
- C. CSS-only 3D: lightest, but no real model, lighting or reflections; falls short of "three.js and Blender".

**Motion in the app**
- **1. CSS + IntersectionObserver (picked).** No new library; the reference does the same; keeps app routes small.
- 2. Motion (Framer Motion): nicer page transitions, but about 40 KB on every screen.

**Extra (picked):** the 3D coin on the paid screen, loaded on demand.

## Left to the builder
Exact cream/dark values and grid styling, font weights and sizes, animation timings and easing, model proportions,
materials and lighting, card-stack content, which heading words get the highlight, the FAQ wording (facts only),
the low-end device thresholds, and the laptop/phone layouts, all within the goals above.

Plan: `docs/superpowers/plans/2026-12-24-pixel-3d-redesign.md`

## Change after stage 3 preview (owner, 2026-12-24)

The owner saw the card-and-coins hero and asked for a different animation. From four options the owner chose "phone to phone payment" ("1 wala lagao").

What the hero shows now: two 3D phones facing each other at a slight angle.
- The left phone is the merchant. Its screen reads "Requesting $5.00".
- Lime sound rings travel from the merchant phone to the payer phone on the right. The payer screen shows "Pay $5.00".
- A FlashTap coin lifts off the payer phone and flies in an arc to the merchant phone.
- The merchant screen turns green with a check and "Paid".
- After a pause, the loop starts over, roughly every 6 to 7 seconds.

Unchanged from the earlier spec: the poster image shows first and the 3D fades in on top. The same fallbacks still hold (reduced motion, weak device, data saver, no WebGL, context loss, load error). The scene pauses offscreen and when the tab is hidden, and it still never blocks scrolling. Pointer tilt stays subtle and only applies to a fine pointer. three.js stays out of the initial landing JS. Screen text is drawn in three.js (canvas texture), not baked in Blender, so it stays sharp and doesn't depend on fonts. The Coin node stays in the GLB because the paid screen (Task 7) uses it.

Builder's calls: phone proportions, ring style, timing curve, camera.
