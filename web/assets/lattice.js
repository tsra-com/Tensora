/* =====================================================================
   Tensora "tensor lattice" background
   An isometric grid of points (the cube grid from the logo) behind every page:
   - a slow band of light sweeps across the lattice and lifts the points it passes
   - small data packets travel along the three grid axes and turn at nodes
   - points near the cursor light up and lean away from it
   - the lattice drifts a little with scroll (parallax)
   Respects prefers-reduced-motion (draws one still frame) and pauses when the tab is hidden.
   ===================================================================== */
(function () {
  if (document.getElementById("lattice")) return;
  const cv = document.createElement("canvas");
  cv.id = "lattice";
  cv.setAttribute("aria-hidden", "true");
  cv.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none";
  document.body.prepend(cv);
  const ctx = cv.getContext("2d");

  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const C30 = Math.cos(Math.PI / 6);
  const PALETTE = ["0,201,154", "47,212,255", "166,240,74", "255,207,74"];
  // Isometric axes in screen space: along x-axis, along y-axis, and vertical.
  const AXES = [[C30, 0.5], [-C30, 0.5], [0, 1]];

  let W, H, DPR, step, cols, rows, pts = [], packets = [];
  const mouse = { x: -9999, y: -9999, k: 0 };

  function build() {
    DPR = Math.min(devicePixelRatio || 1, 1.5);
    W = innerWidth; H = innerHeight;
    cv.width = W * DPR; cv.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    step = W < 700 ? 54 : 44;                       // distance between neighbouring nodes
    const dx = step * C30 * 2, dy = step;            // isometric lattice: staggered rows
    cols = Math.ceil(W / dx) + 3; rows = Math.ceil((H + 200) / (dy / 2)) + 3;
    pts = [];
    for (let r = -1; r < rows; r++) for (let c = -1; c < cols; c++) {
      const x = c * dx + (r & 1 ? dx / 2 : 0), y = r * dy / 2;
      pts.push({ x, y, seed: Math.random() });
    }
    const n = W < 700 ? 7 : 14;
    packets = Array.from({ length: n }, spawn);
  }

  function spawn() {
    const p = pts[(Math.random() * pts.length) | 0] || { x: 0, y: 0 };
    return {
      x: p.x, y: p.y,
      a: (Math.random() * 3) | 0, dir: Math.random() < 0.5 ? 1 : -1,
      left: step, speed: 38 + Math.random() * 46,
      col: PALETTE[(Math.random() * PALETTE.length) | 0],
      trail: [], life: 6 + Math.random() * 8,
    };
  }

  function stepPacket(p, dt) {
    const [ax, ay] = AXES[p.a];
    const d = Math.min(p.left, p.speed * dt);
    p.x += ax * d * p.dir; p.y += ay * d * p.dir; p.left -= d;
    p.trail.push([p.x, p.y]); if (p.trail.length > 18) p.trail.shift();
    p.life -= dt;
    if (p.left <= 0.01) {                             // at a node: maybe turn onto another axis
      if (Math.random() < 0.35) { p.a = (p.a + 1 + ((Math.random() * 2) | 0)) % 3; }
      if (Math.random() < 0.15) p.dir *= -1;
      p.left = p.a === 2 ? step : step;              // every axis spans one edge of the lattice
    }
  }

  let t = 0, last = performance.now(), running = true;
  // A background does not need 60 fps: draw at ~30 fps to save battery on phones.
  function frame(now) {
    if (running && !reduce) requestAnimationFrame(frame);
    if (now - last < 32) return;
    const dt = Math.min(0.05, (now - last) / 1000); last = now; t += dt;
    draw(dt);
  }

  function draw(dt) {
    ctx.clearRect(0, 0, W, H);
    const sy = (scrollY * 0.12) % step;               // gentle parallax, wraps by one cell
    // sweeping light band: a diagonal line that crosses the screen every ~14 s
    const period = 14, phase = (t % period) / period;
    const bandPos = -H + phase * (W + 2 * H);         // position along x + y
    mouse.k += ((mouse.x > -999 ? 1 : 0) - mouse.k) * 0.08;

    for (const p of pts) {
      let x = p.x, y = p.y - sy;
      if (y < -20 || y > H + 20) continue;
      const band = Math.exp(-Math.pow((x + y * 0.8 - bandPos) / 170, 2));
      let a = 0.13 + 0.04 * Math.sin(t * 0.8 + p.seed * 6.28) + band * 0.5;
      let lift = band * 3;
      // cursor: light up and lean away
      const mx = x - mouse.x, my = y - mouse.y, md = Math.hypot(mx, my);
      if (md < 200 && mouse.k > 0.01) {
        const f = (1 - md / 200) * mouse.k;
        a += f * 0.6;
        x += (mx / (md || 1)) * f * 7; y += (my / (md || 1)) * f * 7;
      }
      const r = 1.5 + band * 1.1;
      ctx.fillStyle = band > 0.25 ? `rgba(125,255,214,${a})` : `rgba(170,255,225,${a})`;
      ctx.fillRect(x - r / 2, y - lift - r / 2, r, r);
    }

    // faint lattice edges only inside the light band (gives the cube-grid structure away)
    ctx.lineWidth = 1;
    ctx.strokeStyle = "rgba(125,255,214,0.10)";
    ctx.beginPath();
    for (const p of pts) {
      const x = p.x, y = p.y - sy;
      if (y < -20 || y > H + 20) continue;
      const band = Math.exp(-Math.pow((x + y * 0.8 - bandPos) / 140, 2));
      if (band < 0.25) continue;
      ctx.moveTo(x, y); ctx.lineTo(x + C30 * step, y + step / 2);
      ctx.moveTo(x, y); ctx.lineTo(x - C30 * step, y + step / 2);
    }
    ctx.stroke();

    // packets with fading trails
    for (let i = 0; i < packets.length; i++) {
      const p = packets[i];
      if (!reduce) stepPacket(p, dt);
      const tr = p.trail, fade = Math.min(1, p.life / 1.2, (14 - p.life) / 1);
      for (let j = 1; j < tr.length; j++) {
        const k = j / tr.length;
        ctx.strokeStyle = `rgba(${p.col},${0.45 * k * fade})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(tr[j - 1][0], tr[j - 1][1] - sy); ctx.lineTo(tr[j][0], tr[j][1] - sy); ctx.stroke();
      }
      ctx.fillStyle = `rgba(${p.col},${0.9 * fade})`;
      ctx.beginPath(); ctx.arc(p.x, p.y - sy, 1.8, 0, 6.283); ctx.fill();
      if (p.life <= 0 || p.x < -60 || p.x > W + 60 || p.y - sy < -60 || p.y - sy > H + 60) packets[i] = spawn();
    }
  }

  build();
  addEventListener("resize", () => { build(); if (reduce) draw(0); });
  addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; }, { passive: true });
  addEventListener("pointerleave", () => { mouse.x = mouse.y = -9999; });
  document.addEventListener("mouseleave", () => { mouse.x = mouse.y = -9999; });
  document.addEventListener("visibilitychange", () => {
    running = !document.hidden;
    if (running && !reduce) { last = performance.now(); requestAnimationFrame(frame); }
  });
  if (reduce) draw(0); else requestAnimationFrame(frame);
})();
