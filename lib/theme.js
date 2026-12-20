export const THEME_KEY = "flashtap:theme";
export const THEME_EVENT = "flashtap:theme";

// One palette per theme. Every colour in the app comes from these (see globals.css).
export const TOKENS = {
  dark: {
    ink: "#0B1120", panel: "#111A2E", field: "#0A1222", line: "#1E2A44",
    fg: "#F1F5F9", muted: "#94A3B8", subtle: "#7C8BA1",
    accent: "#60A5FA", "accent-2": "#818CF8", "accent-fg": "#0B1120",
    success: "#10B981", warn: "#FBBF24", danger: "#F87171",
  },
  light: {
    ink: "#F6F8FC", panel: "#FFFFFF", field: "#F1F5F9", line: "#E2E8F0",
    fg: "#0F172A", muted: "#475569", subtle: "#64748B",
    accent: "#2563EB", "accent-2": "#4F46E5", "accent-fg": "#FFFFFF",
    success: "#047857", warn: "#B45309", danger: "#B91C1C",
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
