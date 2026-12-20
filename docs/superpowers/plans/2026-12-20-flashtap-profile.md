# FlashTap Profile Implementation Plan

**Goal:** Local profile (photo + name), name in request links, identicon for payers.
**Spec:** `docs/superpowers/specs/2026-12-20-flashtap-profile-design.md`
**Constraints:** No new dependency. No server. Lint rules: no setState directly in effects, no ref reads in render. Theme tokens only (themeClasses test).

### Task 1: Pure helpers (TDD)
- `lib/profile.js`: `PROFILE_KEY="flashtap:profile"`, `cleanName(s) -> string` (trim, collapse spaces, strip control chars, ≤40 chars), `validPhoto(s) -> bool` (`data:image/jpeg;base64,` prefix, ≤60 000 chars), `parseProfile(raw) -> {name, photo|null}` (bad JSON → empty).
- `lib/avatar.js`: `identicon(address) -> {color, cells: boolean[25]}` deterministic, case-insensitive, mirrored columns, differs between addresses.
- `lib/payload.js`: `requestToUrl(req, origin, name?)` appends `&n=` when cleaned name is non-empty; `nameFromUrl(params) -> string` cleaned.
- Tests first in `lib/profile.test.js`, `lib/avatar.test.js`, `lib/payload.test.js`.

### Task 2: UI
- `hooks/useProfile.js` (useSyncExternalStore on localStorage + event), `components/ui/Avatar.jsx` (photo or identicon SVG), `app/profile/page.js` (photo picker with canvas crop to 128×128 JPEG, name, Save, Remove photo).
- Home `ProfileCard` ("Hi, name" / "Set up your profile"), RainbowKit `avatar` prop shows own photo.
- `RequestCard` passes profile name; request invoice name defaults to profile name; `PayConfirm` shows Avatar + name ("Name set by the requester — check the address") above the address, name from `n=` or invoice.
- Checks: tests, lint, build; headless: set profile with an image, see header/home, create a request link containing `n=`, open it as payer and see name + identicon; both themes.

### Final
Push, fast-forward main, production READY, owner phone check.
