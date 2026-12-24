import layout from "./heroScene.json";

// Draws the hero phones' screens (lib/heroScene.json "screens") on a 2D canvas, for a three.js CanvasTexture.
// scripts/3d/build_models.py draws the same items with Pillow for the poster, so both read the same layout.
// Text uses the system's bold sans: no font download, sharp at any size.

export const SCREEN_PX = layout.screen.px;
const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Inter, Helvetica, Arial, sans-serif';
const color = (name) => layout.colors[name] ?? name;

// Drawn with arcTo rather than ctx.roundRect, which Safari < 16 and Firefox < 112 lack.
function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// FlashTap mark (black) on a lime tile, then the wordmark, at the top left of every screen.
function header(ctx, ink) {
  ctx.fillStyle = color("lime");
  roundRect(ctx, 40, 84, 56, 56, 16);
  ctx.fill();
  const s = 36 / 66;
  ctx.fillStyle = color("black");
  for (const poly of layout.mark) {
    ctx.beginPath();
    poly.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](68 + (x - 54.5) * s, 112 + (y - 55) * s));
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = color(ink);
  ctx.font = `800 30px ${FONT}`;
  ctx.textAlign = "left";
  ctx.fillText("FlashTap", 110, 123);
}

// Check mark centred at (cx, cy); `size` is about half its width.
export const CHECK = [[-0.45, 0.02], [-0.13, 0.33], [0.47, -0.3]];

function item(ctx, [kind, ...a]) {
  if (kind === "header") return header(ctx, a[0]);
  if (kind === "text") {
    const [text, x, y, size, weight, c] = a;
    ctx.fillStyle = color(c);
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = "center";
    return ctx.fillText(text, x, y);
  }
  if (kind === "rrect") {
    const [x, y, w, h, r, c] = a;
    ctx.fillStyle = color(c);
    roundRect(ctx, x, y, w, h, r);
    return ctx.fill();
  }
  if (kind === "circle") {
    const [cx, cy, r, c] = a;
    ctx.fillStyle = color(c);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    return ctx.fill();
  }
  if (kind === "check") {
    const [cx, cy, size, width, c] = a;
    ctx.strokeStyle = color(c);
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    CHECK.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](cx + x * size, cy + y * size));
    return ctx.stroke();
  }
  if (kind === "waves") {
    // Four sound bars, centred at (cx, cy).
    const [cx, cy, c] = a;
    ctx.fillStyle = color(c);
    [16, 32, 24, 12].forEach((h, i) => {
      roundRect(ctx, cx - 22 + i * 12, cy - h / 2, 7, h, 3.5);
      ctx.fill();
    });
  }
}

function draw(ctx, name) {
  const screen = layout.screens[name];
  const [w, h] = SCREEN_PX;
  ctx.fillStyle = color(screen.bg);
  ctx.fillRect(0, 0, w, h);
  ctx.textBaseline = "alphabetic";
  screen.items.forEach((it) => item(ctx, it));
}

// Screen state from heroPose: state `a`, with `b` revealed over it by a circle that grows from b's "reveal" point
// (the check for "Paid", the button for the payer) as k goes 0..1. Cleaner than a cross-fade of two texts.
export function drawScreen(ctx, { a, b, k }) {
  draw(ctx, a);
  if (k <= 0 || b === a) return;
  const [w, h] = SCREEN_PX;
  const [x, y] = layout.screens[b].reveal;
  const far = Math.max(Math.hypot(x, y), Math.hypot(w - x, y), Math.hypot(x, h - y), Math.hypot(w - x, h - y));
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, far * k, 0, Math.PI * 2);
  ctx.clip();
  draw(ctx, b);
  ctx.restore();
}
