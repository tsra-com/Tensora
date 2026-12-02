/* Tensora social video kit: deterministic frame rendering (render(t) draws the frame for time t).
   Shared by v1..v5. Size 1080x1080. */
/* Size: square 1080x1080 by default; landscape with ?w=1920&h=1080 */
(() => { const q = new URLSearchParams(location.search); if (q.get("w")) { window.VW = +q.get("w"); window.VH = +(q.get("h") || 1080); } })();
window.W = window.VW || 1080; window.H = window.VH || 1080;
document.documentElement.style.width = document.body.style.width = W + "px";
document.documentElement.style.height = document.body.style.height = H + "px";
if (W > H) document.documentElement.classList.add("wide");
const clamp = x => Math.max(0, Math.min(1, x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const eo = x => 1 - Math.pow(1 - x, 3);
const eio = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const $ = id => document.getElementById(id);
const PAL = ["0,201,154", "47,212,255", "166,240,74", "255,207,74"];

/* layer envelope: fade + rise in, fade + blur out */
function env(el, t, a, b, { rise = 36, scale = .975, out = .45 } = {}) {
  const i = eo(seg(t, a, a + .55)), o = seg(t, b - out, b);
  const op = Math.min(i, 1 - o);
  el.style.opacity = op;
  el.style.transform = `translateY(${(1 - i) * rise - o * 18}px) scale(${scale + (1 - scale) * i + o * .02})`;
  el.style.filter = `blur(${(1 - i) * 8 + o * 6}px)`;
  return op > 0.001;
}
/* reveal children one by one */
function stagger(els, t, a, step, dur = .45, rise = 26) {
  [...els].forEach((e, i) => { const k = eo(seg(t, a + i * step, a + i * step + dur)); e.style.opacity = k; e.style.transform = `translateY(${(1 - k) * rise}px)`; });
}
function typeText(el, str, t, a, cps = 38) {
  const n = Math.max(0, Math.floor((t - a) * cps));
  el.textContent = str.slice(0, n);
  return n >= str.length;
}

/* ---------- background: lattice, sweep band, packets (deterministic) ---------- */
let cv, ctx, pts = [], packets = [];
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function setupBg(seed = 7) {
  cv = document.createElement("canvas"); cv.width = W; cv.height = H; cv.id = "bg";
  document.body.prepend(cv); ctx = cv.getContext("2d");
  const step = 46, C30 = Math.cos(Math.PI / 6), dx = step * C30 * 2, dy = step;
  for (let r = -1; r < H / (dy / 2) + 2; r++) for (let c = -1; c < W / dx + 2; c++)
    pts.push({ x: c * dx + (r & 1 ? dx / 2 : 0), y: r * dy / 2 });
  const R = rng(seed), AX = [[C30, .5], [-C30, .5], [0, 1]];
  for (let i = 0; i < 12; i++) {
    const p = pts[Math.floor(R() * pts.length)];
    const path = [[p.x, p.y]]; let x = p.x, y = p.y;
    for (let k = 0; k < 40; k++) { const a = AX[Math.floor(R() * 3)], d = R() < .5 ? 1 : -1; x += a[0] * step * d; y += a[1] * step * d; path.push([x, y]); }
    packets.push({ path, speed: 1.4 + R() * 1.6, off: R() * 10, col: PAL[i % 4] });
  }
}
function glow(x, y, r, stops, alpha = 1) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r); stops.forEach(([o, c]) => g.addColorStop(o, c));
  ctx.globalAlpha = alpha; ctx.fillStyle = g; ctx.fillRect(x - r, y - r, 2 * r, 2 * r); ctx.globalAlpha = 1;
}
function drawBg(t, { tide = .7, band = true, bandPeriod = 7 } = {}) {
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#000"; ctx.fillRect(0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#000306"); g.addColorStop(.55, "#00151a"); g.addColorStop(1, `rgba(0,${Math.round(80 + 70 * tide)},${Math.round(64 + 44 * tide)},1)`);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  glow(W * .2, H * 1.05, 620, [[0, "rgba(0,163,126,.45)"], [1, "rgba(0,163,126,0)"]], tide);
  glow(W * .85, H * .95, 520, [[0, "rgba(0,201,154,.3)"], [1, "rgba(0,201,154,0)"]], tide);
  const bandPos = -H + ((t % bandPeriod) / bandPeriod) * (W + 2 * H);
  for (const p of pts) {
    const b = band ? Math.exp(-Math.pow((p.x + p.y * .8 - bandPos) / 160, 2)) : 0;
    const a = .12 + b * .5, r = 1.6 + b * 1.2;
    ctx.fillStyle = `rgba(150,255,220,${a})`; ctx.fillRect(p.x - r / 2, p.y - b * 3 - r / 2, r, r);
  }
  if (band) {
    ctx.strokeStyle = "rgba(125,255,214,.09)"; ctx.lineWidth = 1; ctx.beginPath();
    const C30 = Math.cos(Math.PI / 6);
    for (const p of pts) { const b = Math.exp(-Math.pow((p.x + p.y * .8 - bandPos) / 130, 2)); if (b < .3) continue; ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + C30 * 46, p.y + 23); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - C30 * 46, p.y + 23); }
    ctx.stroke();
  }
  for (const k of packets) {
    const pos = (t * k.speed + k.off) % (k.path.length - 1), i = Math.floor(pos), f = pos - i;
    const trail = [];
    for (let s = 0; s < 14; s++) { const q = pos - s * .06; if (q < 0) break; const j = Math.floor(q), ff = q - j; const A = k.path[j], B = k.path[j + 1]; trail.push([A[0] + (B[0] - A[0]) * ff, A[1] + (B[1] - A[1]) * ff]); }
    for (let s = 1; s < trail.length; s++) { ctx.strokeStyle = `rgba(${k.col},${.5 * (1 - s / trail.length)})`; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(...trail[s - 1]); ctx.lineTo(...trail[s]); ctx.stroke(); }
    if (trail[0]) { ctx.fillStyle = `rgba(${k.col},.95)`; ctx.beginPath(); ctx.arc(trail[0][0], trail[0][1], 2.2, 0, 6.283); ctx.fill(); }
  }
}

/* ---------- logo cube (SVG) ---------- */
const CUBE = `<svg viewBox="0 0 64 64" class="cube"><defs>
<linearGradient id="tsA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00c99a"/><stop offset=".45" stop-color="#2fd4ff"/><stop offset="1" stop-color="#a6f04a"/></linearGradient>
<linearGradient id="tsB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2fd4ff"/><stop offset=".5" stop-color="#a6f04a"/><stop offset="1" stop-color="#ffcf4a"/></linearGradient>
<linearGradient id="tsD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b5a4b"/><stop offset="1" stop-color="#03231e"/></linearGradient></defs>
<g class="fT"><path d="M32 5 57 19.5 32 34 7 19.5z" fill="url(#tsA)"/><path d="M19.5 12.2 44.5 26.8M44.5 12.2 19.5 26.8" stroke="#000507" stroke-width="1.2" opacity=".55"/></g>
<g class="fL"><path d="M7 19.5 32 34v26L7 45.5z" fill="url(#tsD)"/><path d="M19.5 26.8v26M7 32.5 32 47" stroke="#7dffd6" stroke-width="1" opacity=".45"/></g>
<g class="fR"><path d="M57 19.5 32 34v26l25-14.5z" fill="url(#tsB)"/><path d="M44.5 26.8v26M32 47l25-14.5" stroke="#000507" stroke-width="1.2" opacity=".55"/></g></svg>`;

/* ---------- end card (logo assembles, wordmark, tagline, url) ---------- */
function endCardHTML(tag, sub) {
  return `<div class="layer" id="end"><div class="endcube">${CUBE}</div><div class="word" id="endWord">${[..."TENSORA"].map(c => `<span>${c}</span>`).join("")}</div>
  <div class="tag" id="endTag">${tag}</div><div class="url" id="endUrl">${sub}</div></div>`;
}
function endCard(t, a, b) {
  const el = $("end"); if (!el) return;
  if (!env(el, t, a, b, { rise: 0, scale: 1, out: .35 })) return;
  const k = eio(seg(t, a, a + 1.1)), off = (1 - k) * 150;
  el.querySelector(".fT").setAttribute("transform", `translate(0 ${-off / 6})`);
  el.querySelector(".fL").setAttribute("transform", `translate(${-off / 7} ${off / 12})`);
  el.querySelector(".fR").setAttribute("transform", `translate(${off / 7} ${off / 12})`);
  const c = el.querySelector(".endcube"); c.style.transform = `scale(${.75 + .25 * eo(seg(t, a, a + 1.2))}) rotate(${(1 - k) * -8}deg)`;
  [...$("endWord").children].forEach((s, i) => { const q = eo(seg(t, a + .9 + i * .06, a + 1.3 + i * .06)); s.style.opacity = q; s.style.transform = `translateY(${(1 - q) * 40}px)`; s.style.filter = `blur(${(1 - q) * 8}px)`; });
  $("endTag").style.opacity = eo(seg(t, a + 1.5, a + 2)); $("endUrl").style.opacity = eo(seg(t, a + 1.8, a + 2.3));
  glow(W / 2, H * .4, 460, [[0, "rgba(0,201,154,.35)"], [1, "rgba(0,201,154,0)"]], eo(seg(t, a, a + 1)) * (1 - seg(t, b - .35, b)));
}
