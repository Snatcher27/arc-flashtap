export const THEME_KEY = "flashtap:theme";
export const THEME_EVENT = "flashtap:theme";

// One palette per theme. Every colour in the app comes from these (see globals.css).
export const TOKENS = {
  dark: {
    ink: "#0A0A0A", panel: "#151515", field: "#101010", line: "#262626",
    fg: "#FAFAFA", muted: "#A3A3A3", subtle: "#8A8A8A",
    accent: "#C6F432", "accent-2": "#A3E635", "accent-fg": "#0A0A0A",
    success: "#4ADE80", warn: "#FBBF24", danger: "#F87171",
  },
  light: {
    ink: "#F5F5F2", panel: "#FFFFFF", field: "#EFEFEA", line: "#E2E2DC",
    fg: "#0A0A0A", muted: "#525252", subtle: "#6B6B6B",
    accent: "#3F6212", "accent-2": "#4D7C0F", "accent-fg": "#FFFFFF",
    success: "#15803D", warn: "#B45309", danger: "#B91C1C",
  },
};

export const resolveTheme = (stored, systemDark) => (stored === "dark" || stored === "light" ? stored : systemDark ? "dark" : "light");
export const nextTheme = (t) => (t === "dark" ? "light" : "dark");

// WCAG contrast ratio between two #RRGGBB colours.
export function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// Runs in <head> before paint so the page never flashes the wrong theme.
export const THEME_SCRIPT = `(function(){var d=document.documentElement;try{var s=localStorage.getItem("${THEME_KEY}");d.dataset.theme=(s==="dark"||s==="light")?s:(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch(e){d.dataset.theme="dark"}})()`;
