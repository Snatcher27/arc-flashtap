import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("..", import.meta.url).pathname;
const FORBIDDEN = /\b(?:hover:|focus:|placeholder:|group-hover:)?(?:text|bg|border|from|to|via|shadow)-(?:white|black|zinc-\d+|yellow-\d+|gray-\d+|slate-\d+|amber-\d+|emerald-[1-4]00)(?:\/\d+)?\b/g;
// Status text must use the success / warn / danger tokens: palette reds and greens vanish on white.
const STATUS_TEXT = /\b(?:hover:)?text-(?:red|green|rose|orange|sky|blue|indigo|emerald)-\d+(?:\/\d+)?\b/g;
const OLD_YELLOW = /#facc15|250,\s*204,\s*21/i;
// Deliberate fixed colours: QR codes need white paper, the Mainnet banner is a red warning,
// the Paid overlay is dark text on green in both themes.
const ALLOWED = {
  "components/RequestCard.jsx": ["bg-white"],
  "components/QrScan.jsx": ["bg-black"],
  "components/AppHeader.jsx": ["text-white"],
  "components/ui/Toast.jsx": ["text-white"], // on red-600 / emerald-700 in both themes
  "components/ui/Button.jsx": ["text-white"], // danger button on red-600
  "components/PaidOverlay.jsx": ["text-black", "bg-black/10", "bg-black/15", "border-black/20", "text-black/70"],
  "components/PaidCoin.jsx": ["bg-black"], // check badge on the Paid overlay's fixed green
};

function files(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(js|jsx)$/.test(n) && !/\.test\.js$/.test(n) ? [p] : [];
  });
}

describe("theme classes", () => {
  it("no hard-coded palette colours outside the allowed spots", () => {
    const bad = [];
    for (const f of [...files(join(ROOT, "app")), ...files(join(ROOT, "components"))]) {
      const rel = f.slice(ROOT.length);
      const src = readFileSync(f, "utf8");
      const allowed = ALLOWED[rel] ?? [];
      for (const m of src.match(FORBIDDEN) ?? []) if (!allowed.includes(m)) bad.push(`${rel}: ${m}`);
      for (const m of src.match(STATUS_TEXT) ?? []) bad.push(`${rel}: ${m}`);
      if (OLD_YELLOW.test(src)) bad.push(`${rel}: old yellow`);
    }
    expect(bad).toEqual([]);
  });
});
