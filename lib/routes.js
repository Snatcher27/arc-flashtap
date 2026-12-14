export const APP_HOME = "/app";

export const isLanding = (pathname) => pathname === "/";

export function isTabActive(href, pathname) {
  if (!pathname) return false;
  if (href === APP_HOME) return pathname === APP_HOME;
  return pathname === href || pathname.startsWith(`${href}/`);
}
