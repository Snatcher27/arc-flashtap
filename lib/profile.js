// Profile lives on this phone only: a display name and an optional small JPEG photo.
export const PROFILE_KEY = "flashtap:profile";
export const PROFILE_EVENT = "flashtap:profile";
export const NAME_MAX = 40;
const PHOTO_MAX = 60_000;
const PHOTO_PREFIX = "data:image/jpeg;base64,";

export function cleanName(s) {
  if (typeof s !== "string") return "";
  const flat = s.replace(/[\u0000-\u001f\u007f-\u009f]/g, " ").replace(/\s+/g, " ").trim();
  return Array.from(flat).slice(0, NAME_MAX).join("").trim();
}

export const validPhoto = (s) => typeof s === "string" && s.startsWith(PHOTO_PREFIX) && s.length <= PHOTO_MAX && /^[A-Za-z0-9+/=]+$/.test(s.slice(PHOTO_PREFIX.length));

export function parseProfile(raw) {
  try {
    const o = JSON.parse(raw ?? "null") ?? {};
    return { name: cleanName(o.name), photo: validPhoto(o.photo) ? o.photo : null };
  } catch {
    return { name: "", photo: null };
  }
}
