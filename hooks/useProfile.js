"use client";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { PROFILE_EVENT, PROFILE_KEY, cleanName, parseProfile, validPhoto } from "@/lib/profile";

function subscribe(cb) {
  window.addEventListener(PROFILE_EVENT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(PROFILE_EVENT, cb);
    window.removeEventListener("storage", cb);
  };
}
const read = () => {
  try {
    return localStorage.getItem(PROFILE_KEY);
  } catch {
    return null;
  }
};

// Saves the profile on this phone. Returns false if the browser refused (storage full or blocked).
export function saveProfile({ name, photo }) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify({ name: cleanName(name), photo: validPhoto(photo) ? photo : null }));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(PROFILE_EVENT));
  return true;
}

export function useProfile() {
  const raw = useSyncExternalStore(subscribe, read, () => null);
  const profile = useMemo(() => parseProfile(raw), [raw]);
  const save = useCallback((p) => saveProfile(p), []);
  return { ...profile, save };
}

// Center-crops an image file to a 128×128 JPEG data URL.
export async function photoFromFile(file) {
  const bmp = await createImageBitmap(file);
  const side = Math.min(bmp.width, bmp.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  canvas.getContext("2d").drawImage(bmp, (bmp.width - side) / 2, (bmp.height - side) / 2, side, side, 0, 0, 128, 128);
  bmp.close?.();
  const url = canvas.toDataURL("image/jpeg", 0.85);
  if (!validPhoto(url)) throw new Error("Photo could not be used");
  return url;
}
