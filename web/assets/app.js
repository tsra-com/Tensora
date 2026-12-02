/* =====================================================================
   TENSORA — script bersama untuk semua halaman
   - CONFIG di bawah berlaku untuk semua halaman (kecuali index.html
     yang punya CONFIG sendiri; samakan nilainya).
   - Data GPU & model di sini adalah CONTOH. Ganti dengan data asli.
   ===================================================================== */
(function () {
const CONFIG = {
  NAME: "Tensora",
  NAME_UP: "TENSORA",
  TICKER: "TSRA",
  CONTRACT: "0x0000000000000000000000000000000000000000",
  CHAIN: "Hyperliquid",
  BUILT_ON: "Elysium",
  SUPPORT_EMAIL: "support@entertensora.com",
  links: { x: "https://x.com/entertensora", github: "https://github.com/tsra-com/Tensora", elysium: "https://elysium.kinetiq.xyz", hyperliquid: "https://hyperliquid.xyz", x402: "https://www.x402.org/" }
};

/* [nama, VRAM GB, harga listing/jam, harga Tensora/jam, arsitektur] */
const GPUS = [
  ["RTX 2000 Ada",16,0.24,0.17,"Ada"],["RTX A4000",16,0.25,0.17,"Ampere"],["RTX A4500",20,0.25,0.17,"Ampere"],
  ["RTX A5000",24,0.27,0.19,"Ampere"],["RTX 4000 Ada",20,0.28,0.20,"Ada"],["RTX 3090",24,0.50,0.35,"Ampere"],
  ["RTX PRO 4000",24,0.57,0.40,"Blackwell"],["L4",24,0.59,0.41,"Ada"],["A40",48,0.59,0.41,"Ampere"],
  ["RTX A6000",48,0.59,0.41,"Ampere"],["RTX PRO 4500",32,0.72,0.50,"Blackwell"],["L40",48,0.82,0.57,"Ada"],
  ["RTX 4090",24,0.89,0.62,"Ada"],["RTX PRO 5000",48,0.96,0.67,"Blackwell"],["RTX 6000 Ada",48,0.99,0.69,"Ada"],
  ["L40S",48,1.09,0.76,"Ada"],["RTX 5090",32,1.19,0.83,"Blackwell"],["A100 PCIe",80,1.79,1.25,"Ampere"],
  ["A100 SXM",80,1.79,1.25,"Ampere"],["RTX PRO 6000",96,2.49,1.74,"Blackwell"],["RTX PRO 6000 WK",96,2.59,1.81,"Blackwell"],
  ["H100 PCIe",80,2.89,2.02,"Hopper"],["H100 NVL",94,3.19,2.23,"Hopper"],["H200 NVL",143,3.79,2.65,"Hopper"],
  ["H100 SXM",80,3.99,2.79,"Hopper"],["H200 SXM",141,5.29,3.70,"Hopper"],["B200",180,7.99,5.59,"Blackwell"],
  ["B300",288,8.99,6.29,"Blackwell"]
];
/* [id, nama, tipe, satuan, harga listing, deskripsi] — harga Tensora = 70% */
const MODELS = [
  ["flux-schnell","FLUX.1 [schnell]","Image","1 image",0.006,"Fast images in seconds, made for drafts and ideas."],
  ["z-image-turbo","Z-Image Turbo","Image","1 image",0.01,"Photoreal images from prompts in English or Chinese."],
  ["p-image","P-Image","Image","1 image",0.005,"Quick images that expand a short prompt on their own."],
  ["flux-dev","FLUX.1 [dev]","Image","1 image",0.045,"Detailed images with sharper faces and lettering."],
  ["qwen-image","Qwen Image","Image","1 image",0.035,"Images with clean, readable text inside them."],
  ["seedream-4","Seedream 4.0","Image","1 image",0.05,"Polished, detailed images in any style."],
  ["wan-2.6-image","WAN 2.6 Image","Image","1 image",0.05,"Clean images that follow the prompt closely."],
  ["pruna-video","Pruna Video","Video","5 seconds",0.15,"Short clips of up to 10 seconds from a prompt."],
  ["wan-2.6-video","WAN 2.6 Video","Video","5 seconds",0.9,"Clips up to 15 seconds at 720p that follow the prompt."],
  ["vidu-q3","Vidu Q3","Video","5 seconds",1.4,"Clips up to 16 seconds at 720p with sound and music."],
  ["seedance-2.5","Seedance 2.5","Video","5 seconds",0.9,"Clips up to 30 seconds with native sound at 480p."],
  ["minimax-speech","MiniMax Speech","Voice","1,000 characters",0.18,"Natural, clear voice from text."],
  ["chatterbox-turbo","Chatterbox Turbo","Voice","1,000 characters",0.036,"Fast, expressive voice from text."],
  ["trellis","TRELLIS","3D","1 asset",0.036,"Textured 3D assets from one image, as GLB files."]
];
const DISCOUNT = 0.7;

/* ---------- navigasi ---------- */
const NAV = [
  ["Models", [["catalog.html","Catalog","Every model and what it costs"],["playground.html","Playground","Make images, clips, and voice"],["3d.html","3D","One picture in, one 3D asset out"],["outputs.html","Outputs","All the things you made"]]],
  ["GPUs", [["marketplace.html","Marketplace","Every GPU and its hourly rate"],["instances.html","My instances","What is running for you now"],["serverless.html","Serverless","Your own model behind one endpoint"],["ssh-keys.html","SSH keys","Keys for your next instance"]]],
  ["Account", [["overview.html","Overview","Balance and spend at a glance"],["billing.html","Billing","Credits, deposits, and charges"],["api.html","API & x402","Keys, and how agents pay"],["settings.html","Settings","Your wallet and your limits"]]]
];
const NAV_FLAT = [["index.html#agents","Agents"],["index.html#earn","Earn"],["index.html#token","$" + CONFIG.TICKER],["blog.html","Blog"],["docs.html","Docs"],["roadmap.html","Roadmap"],["changelog.html","Changelog"],["analytics.html","Analytics"]];
const SIDE = [
  ["Account", [["overview.html","Overview","i-grid"],["billing.html","Billing","i-card"],["api.html","API & x402","i-key"],["settings.html","Settings","i-gear"]]],
  ["GPUs", [["marketplace.html","Marketplace","i-gpu"],["instances.html","My instances","i-server"],["serverless.html","Serverless","i-layers"],["ssh-keys.html","SSH keys","i-terminal"]]],
  ["Models", [["playground.html","Playground","i-spark"],["3d.html","3D","i-3d"],["outputs.html","Outputs","i-img"],["catalog.html","Catalog","i-list"]]]
];

/* ---------- helper ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const svg = (id, cls = "ico", style = "") => `<svg class="${cls}" ${style ? `style="${style}"` : ""}><use href="#${id}"/></svg>`;
const money = (n, d) => "$" + (d != null ? n.toFixed(d) : n.toFixed(4).replace(/0{1,2}$/, ""));
const fmt = (n, d = 2) => Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
const icoFor = t => ({ Image: "i-img", Video: "i-vid", Voice: "i-voice", "3D": "i-3d" })[t] || "i-layers";
const rnd = (a, b) => a + Math.random() * (b - a);
const hex = n => [...Array(n)].map(() => "0123456789abcdef"[Math.random() * 16 | 0]).join("");
const short = a => a ? a.slice(0, 6) + "…" + a.slice(-4) : "";
const store = {
  get(k, d) { try { const v = localStorage.getItem("tensora:" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("tensora:" + k, JSON.stringify(v)); } catch (e) {} }
};
const page = document.body.dataset.page || "";

/* ---------- sprite ---------- */
document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true">
  <defs>
    <linearGradient id="lg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stop-color="#00c99a"/><stop offset=".35" stop-color="#2fd4ff"/><stop offset=".7" stop-color="#a6f04a"/><stop offset="1" stop-color="#ffcf4a"/></linearGradient>
  </defs>
  <!-- LOGO: hexagon chip orisinal -->
  <defs><linearGradient id="tsA" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#00c99a"/><stop offset=".45" stop-color="#2fd4ff"/><stop offset="1" stop-color="#a6f04a"/></linearGradient><linearGradient id="tsB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2fd4ff"/><stop offset=".5" stop-color="#a6f04a"/><stop offset="1" stop-color="#ffcf4a"/></linearGradient><linearGradient id="tsD" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0b5a4b"/><stop offset="1" stop-color="#03231e"/></linearGradient></defs><symbol id="logo" viewBox="0 0 64 64"><path d="M32 5 57 19.5 32 34 7 19.5z" fill="url(#tsA)"/><path d="M7 19.5 32 34v26L7 45.5z" fill="url(#tsD)"/><path d="M57 19.5 32 34v26l25-14.5z" fill="url(#tsB)"/><g stroke="#000507" stroke-width="1.2" opacity=".55" fill="none"><path d="M19.5 12.2 44.5 26.8M44.5 12.2 19.5 26.8"/><path d="M44.5 26.8v26M32 47l25-14.5"/></g><g stroke="#7dffd6" stroke-width="1" opacity=".45" fill="none"><path d="M19.5 26.8v26M7 32.5 32 47"/></g></symbol>
  <symbol id="i-gpu" viewBox="0 0 24 24"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="9" cy="12" r="3"/><path d="M15 9h4M15 12h4M15 15h4M5 18v2M19 18v2"/></symbol>
  <symbol id="i-img" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/></symbol>
  <symbol id="i-vid" viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="m3 7 3-4h4L7 7M10 7l3-4h4l-3 4M17 7l3-4"/></symbol>
  <symbol id="i-voice" viewBox="0 0 24 24"><path d="M3 10v4M7 7v10M11 4v16M15 8v8M19 10v4"/></symbol>
  <symbol id="i-3d" viewBox="0 0 24 24"><path d="m12 2 9 5v10l-9 5-9-5V7z"/><path d="m3 7 9 5 9-5M12 12v10"/></symbol>
  <symbol id="i-spark" viewBox="0 0 24 24"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/></symbol>
  <symbol id="i-route" viewBox="0 0 24 24"><circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h8a4 4 0 0 0 0-8H8a4 4 0 0 1 0-8h8"/></symbol>
  <symbol id="i-bot" viewBox="0 0 24 24"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 14h.01M15 14h.01"/></symbol>
  <symbol id="i-chev" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6"/></symbol>
  <symbol id="i-swap" viewBox="0 0 24 24"><path d="M4 8h14l-4-4M20 16H6l4 4"/></symbol>
  <symbol id="i-tag" viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="7.5" r="1.5"/></symbol>
  <symbol id="i-bolt" viewBox="0 0 24 24"><path d="M13 2 4 14h7l-1 8 9-12h-7z"/></symbol>
  <symbol id="i-shield" viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></symbol>
  <symbol id="i-refresh" viewBox="0 0 24 24"><path d="M20 11a8 8 0 0 0-14.6-4.5L3 9M4 13a8 8 0 0 0 14.6 4.5L21 15M3 4v5h5M21 20v-5h-5"/></symbol>
  <symbol id="i-check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/></symbol>
  <symbol id="i-pause" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M10 9v6M14 9v6"/></symbol>
  <symbol id="i-doc" viewBox="0 0 24 24"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4M9 14l2 2 4-4"/></symbol>
  <symbol id="i-link" viewBox="0 0 24 24"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/></symbol>
  <symbol id="i-copy" viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></symbol>
  <symbol id="i-chat" viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z"/></symbol>
  <symbol id="i-menu" viewBox="0 0 24 24"><path d="M4 7h16M4 12h16M4 17h16"/></symbol>
  <symbol id="i-chip" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></symbol>
  <symbol id="i-hl" viewBox="0 0 24 24"><path d="M3 12c3-6 6-6 9 0s6 6 9 0"/><path d="M3 17c3-6 6-6 9 0s6 6 9 0" opacity=".5"/></symbol>
  <symbol id="i-layers" viewBox="0 0 24 24"><path d="m12 3 9 5-9 5-9-5z"/><path d="m3 13 9 5 9-5"/></symbol>
  <symbol id="i-coin" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.7 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2"/></symbol>

  <symbol id="i-key" viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M15 8l2 2"/></symbol>
  <symbol id="i-card" viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></symbol>
  <symbol id="i-gear" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></symbol>
  <symbol id="i-grid" viewBox="0 0 24 24"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></symbol>
  <symbol id="i-server" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="7" rx="2"/><rect x="3" y="13" width="18" height="7" rx="2"/><path d="M7 7.5h.01M7 16.5h.01"/></symbol>
  <symbol id="i-terminal" viewBox="0 0 24 24"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m6 9 3 3-3 3M12 15h6"/></symbol>
  <symbol id="i-list" viewBox="0 0 24 24"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></symbol>
  <symbol id="i-book" viewBox="0 0 24 24"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></symbol>
  <symbol id="i-chart" viewBox="0 0 24 24"><path d="M3 3v18h18"/><path d="m7 15 4-4 3 3 6-6"/></symbol>
  <symbol id="i-receipt" viewBox="0 0 24 24"><path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6"/></symbol>
  <symbol id="i-wallet" viewBox="0 0 24 24"><path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15v13H5a2 2 0 0 1-2-2V5"/><path d="M16 13h.01"/></symbol>
  <symbol id="i-x" viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></symbol>
  <symbol id="i-upload" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/></symbol>
  <symbol id="i-download" viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></symbol>
  <symbol id="i-play" viewBox="0 0 24 24"><path d="m6 4 14 8-14 8z"/></symbol>
  <symbol id="i-stop" viewBox="0 0 24 24"><rect x="5" y="5" width="14" height="14" rx="2"/></symbol>
  <symbol id="i-search" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></symbol>
  <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></symbol>
  <symbol id="i-trash" viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/></symbol>
  <symbol id="i-ext" viewBox="0 0 24 24"><path d="M15 3h6v6M10 14 21 3M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></symbol>
  <symbol id="i-info" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></symbol>
  <symbol id="i-warn" viewBox="0 0 24 24"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></symbol>
  <symbol id="i-clock" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
  <symbol id="i-flame" viewBox="0 0 24 24"><path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-6 6-6 9-1-1-2-2-2-4-1 2-1 4-1 6 0 5 3 8 7 8z"/></symbol>
  <symbol id="i-arrow" viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></symbol>
  <symbol id="i-lock" viewBox="0 0 24 24"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></symbol>
  <symbol id="i-globe" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></symbol>
</svg>`);

/* ---------- background ---------- */
/* Tensor lattice: the animated isometric grid behind every page (assets/lattice.js) */
{ const me = document.currentScript || [...document.scripts].find(s => /assets\/app\.js/.test(s.src));
  const sc = document.createElement("script"); sc.src = new URL("lattice.js", me ? me.src : location.href).href; sc.defer = true; document.head.appendChild(sc); }
if (!$(".bg")) document.body.insertAdjacentHTML("afterbegin", '<div class="bg" aria-hidden="true"><div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div></div><div class="grain" aria-hidden="true"></div>');

/* ---------- nav ---------- */
const navSlot = $("#nav-slot");
if (navSlot) {
  const isOn = h => h.split("#")[0] === page + ".html";
  navSlot.outerHTML = `<nav class="nav" id="nav">
    <a href="index.html" class="logo"><svg><use href="#logo"/></svg><span>${CONFIG.NAME_UP}</span></a>
    <div class="nav-links">
      ${NAV.map(([t, items]) => `<div class="dd"><button>${t} ${svg("i-chev")}</button><div class="dd-menu">${items.map(([h, n, d]) => `<a href="${h}"${isOn(h) ? ' style="background:var(--light)"' : ""}><b>${n}</b><span>${d}</span></a>`).join("")}</div></div>`).join("")}
      ${NAV_FLAT.map(([h, n]) => `<a href="${h}"${isOn(h) ? ' style="color:var(--g1)"' : ""}><span>${n}</span></a>`).join("")}
    </div>
    <div class="nav-social"><a href="${CONFIG.links.x}" target="_blank" rel="noopener" aria-label="Tensora on X" title="X"><svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M18.9 1.2h3.7l-8 9.2 9.4 12.4h-7.4l-5.8-7.6-6.6 7.6H.5l8.6-9.8L0 1.2h7.6l5.2 6.9 6.1-6.9zm-1.3 19.4h2L6.5 3.3H4.3l13.3 17.3z"/></svg></a><a href="${CONFIG.links.github}" target="_blank" rel="noopener" aria-label="Tensora on GitHub" title="GitHub"><svg viewBox="0 0 24 24" width="19" height="19" fill="currentColor" aria-hidden="true"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2-.1-.3-.5-1.5.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4.6 18.3 5 18.3 5c.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3"/></svg></a></div>
    <button class="btn btn-dark" data-connect>Connect wallet</button>
    <button class="burger" aria-label="Menu">${svg("i-menu", "ico", "width:20px;height:20px")}</button>
  </nav>`;
  const nav = $("#nav");
  $(".burger", nav).onclick = () => nav.classList.toggle("open");
}

/* ---------- sidebar app ---------- */
const sideSlot = $("#side-slot");
if (sideSlot) {
  sideSlot.outerHTML = `<aside class="side">${SIDE.map(([t, items]) => `<h5>${t}</h5>${items.map(([h, n, i]) => `<a href="${h}" class="${h === page + ".html" ? "on" : ""}">${svg(i)}${n}</a>`).join("")}`).join("")}
    <div class="bal"><div class="lbl">Credits</div><div style="font-size:22px;font-weight:600;margin-top:6px" data-balance>24.2280</div><a href="billing.html" class="btn btn-dark btn-sm" style="width:100%;margin-top:12px;justify-content:center">Buy credits</a></div></aside>`;
}

/* ---------- footer ---------- */
const footSlot = $("#footer-slot");
if (footSlot) {
  footSlot.outerHTML = `<footer><div class="wrap">
    <div class="fcols">
      <a href="index.html" class="logo" style="border:0;font-size:18px"><svg style="width:30px;height:30px"><use href="#logo"/></svg><span>${CONFIG.NAME_UP}</span></a>
      <div><h5>Models</h5><a href="catalog.html">Catalog</a><a href="playground.html">Playground</a><a href="3d.html">3D</a><a href="outputs.html">Outputs</a></div>
      <div><h5>GPUs</h5><a href="marketplace.html">Marketplace</a><a href="instances.html">My instances</a><a href="serverless.html">Serverless</a><a href="ssh-keys.html">SSH keys</a></div>
      <div><h5>${CONFIG.NAME}</h5><a href="index.html#agents">Agents</a><a href="index.html#earn">Earn</a><a href="index.html#token">$${CONFIG.TICKER}</a><a href="blog.html">Blog</a><a href="docs.html">Docs</a><a href="roadmap.html">Roadmap</a><a href="changelog.html">Changelog</a><a href="analytics.html">Analytics</a><a href="receipts.html">Receipts</a></div>
      <div><h5>Built on</h5><a href="${CONFIG.links.hyperliquid}" target="_blank" rel="noopener">Hyperliquid</a><a href="${CONFIG.links.elysium}">Elysium</a><a href="${CONFIG.links.x402}" target="_blank" rel="noopener">x402</a><a href="${CONFIG.links.x}" target="_blank" rel="noopener">X / Twitter</a><a href="${CONFIG.links.github}" target="_blank" rel="noopener">GitHub</a><a href="terms.html">Terms</a><a href="privacy.html">Privacy</a></div>
    </div>
    <div class="fbot"><span>© 2026 ${CONFIG.NAME}</span><span>Built on ${CONFIG.BUILT_ON} · Settled on ${CONFIG.CHAIN}</span></div>
  </div></footer>`;
}

/* ---------- data-cfg ---------- */
$$("[data-cfg]").forEach(e => e.textContent = CONFIG[e.dataset.cfg]);

/* ---------- nav gelap saat di atas blok .dark ---------- */
function navTheme() {
  const n = $("#nav"); if (!n) return; let d = false;
  $$(".dark").forEach(s => { const r = s.getBoundingClientRect(); if (r.top < 34 && r.bottom > 34) d = true; });
  n.classList.toggle("on-dark", d);
}
addEventListener("scroll", navTheme, { passive: true }); navTheme();

/* ---------- reveal ---------- */
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .08 });
function reveal() { $$(".rv:not(.in)").forEach(e => io.observe(e)); }
reveal();

/* ---------- toast ---------- */
let toastBox;
function toast(msg, icon = "i-check") {
  if (!toastBox) { toastBox = document.createElement("div"); toastBox.className = "toasts"; document.body.appendChild(toastBox); }
  const t = document.createElement("div"); t.className = "toast"; t.innerHTML = svg(icon) + "<span></span>"; t.lastChild.textContent = msg;
  toastBox.appendChild(t); setTimeout(() => { t.style.opacity = 0; t.style.transition = ".3s"; setTimeout(() => t.remove(), 300); }, 2600);
}

/* ---------- copy ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest("[data-copy]"); if (!b) return;
  const v = b.dataset.copy || b.closest(".code")?.querySelector("pre")?.innerText || "";
  navigator.clipboard?.writeText(v).then(() => toast("Copied to clipboard"), () => toast("Copy failed", "i-warn"));
});
function codeBlock(code, lang = "") {
  return `<div class="code">${lang ? `<span class="lang">${lang}</span>` : ""}<button class="cp" data-copy title="Copy">${svg("i-copy")}</button><pre>${code}</pre></div>`;
}

/* ---------- wallet ---------- */
let wallet = store.get("wallet", null);
const walletSubs = [];
function setWallet(a) {
  wallet = a; store.set("wallet", a);
  $$("[data-connect]").forEach(b => { if (b.dataset.keepText == null) b.textContent = a ? short(a) : "Connect wallet"; });
  walletSubs.forEach(f => f(a));
}
function onWallet(f) { walletSubs.push(f); f(wallet); }
function clearWalletSubs() { walletSubs.length = 0; }
document.body.insertAdjacentHTML("beforeend", `<div class="modal-bg" id="walletModal"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="wmT">
  <div class="spread"><h3 id="wmT">Connect a wallet</h3><button class="x" data-close>${svg("i-x")}</button></div>
  <p class="small muted" style="margin:6px 0 10px">Your wallet is your ${CONFIG.NAME} account. Signing in costs no gas and moves no funds.</p>
  <div id="wmBody">
    <button class="wallet-opt" data-w="injected"><span class="wl" style="background:linear-gradient(135deg,#f6851b,#e2761b)">M</span>MetaMask<small>Browser</small></button>
    <button class="wallet-opt" data-w="injected"><span class="wl" style="background:linear-gradient(135deg,#8697ff,#5b6cff)">R</span>Rabby<small>Browser</small></button>
    <button class="wallet-opt" data-w="wc"><span class="wl" style="background:linear-gradient(135deg,#3b99fc,#2b6ccf)">W</span>WalletConnect<small>Phone</small></button>
    <button class="wallet-opt" data-w="injected"><span class="wl" style="background:linear-gradient(135deg,#2fd4ff,#00c99a)">+</span>Other browser wallet<small>Injected</small></button>
  </div>
  <p class="small muted" style="margin-top:14px">By connecting you agree to the <a href="terms.html" style="color:var(--g1)">Terms</a> and <a href="privacy.html" style="color:var(--g1)">Privacy Policy</a>.</p>
</div></div>`);
const wm = $("#walletModal");
/* ---------- API client (backend) ----------
   The site works in two modes:
   - live: served by the Tensora server (same origin). Real SIWE login, balances, outputs, GPUs.
   - demo: opened as a file or on a static host with no backend. Everything is simulated locally. */
class ApiError extends Error { constructor(status, code, message, requestId) { super(message); this.status = status; this.code = code; this.requestId = requestId; } }
async function api(path, { method = "GET", body, timeout = 20000, quiet = false, headers = {} } = {}) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
    res = await fetch(path, { method, credentials: "include", signal: ctl.signal,
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined });
  } catch (e) {
    clearTimeout(tm);
    const timedOut = e.name === "AbortError";
    const err = new ApiError(0, timedOut ? "timeout" : "network", timedOut ? "The server took too long to answer." : "Could not reach the server.");
    if (!quiet) toast(err.message, "i-warn");
    throw err;
  }
  clearTimeout(tm);
  let data = null; try { data = await res.json(); } catch (e) {}
  if (!res.ok) {
    const er = (data && data.error) || {};
    const err = new ApiError(res.status, er.code || "http_" + res.status, er.message || `Request failed (${res.status})`, data && data.requestId);
    if (!quiet) toast(err.message, "i-warn");
    throw err;
  }
  return data;
}
let live = false, config = null, me = null;
// On a real site (http/https) the backend serves these pages, so wait for it instead of flashing demo data.
// Hide data views while checking; retry the health check because phones on mobile data can be slow.
const servedOnline = /^https?:$/.test(location.protocol);
if (servedOnline) {
  document.documentElement.classList.add("checking");
  setTimeout(() => document.documentElement.classList.remove("checking"), 25000); // never hide forever
}
const ready = (async () => {
  if (!servedOnline) return false;
  try {
    let h = null;
    for (const t of [6000, 9000, 12000]) {
      try { h = await api("/healthz", { timeout: t, quiet: true }); break; } catch (e) { h = null; }
    }
    if (!h || !h.ok) { offlineNotice(); return false; }
    config = await api("/v1/config", { quiet: true });
    live = true;
    document.documentElement.classList.add("is-live");
    try { me = await api("/v1/me", { quiet: true }); } catch (e) { me = null; }
    applyMe();
    return true;
  } catch (e) { offlineNotice(); return false; }
})();
ready.finally(() => document.documentElement.classList.remove("checking"));
function offlineNotice() {
  // The live server did not answer: say so instead of silently showing demo numbers.
  const show = () => {
    if (document.getElementById("offlineBar")) return;
    const bar = document.createElement("div");
    bar.id = "offlineBar"; bar.className = "demo-bar";
    bar.style.cssText = "position:fixed;left:50%;top:76px;transform:translateX(-50%);z-index:150;max-width:min(680px,calc(100% - 24px))";
    bar.innerHTML = `${svg("i-warn")}<span>Can't reach the Tensora server right now. Numbers below are a demo, not your account.</span><button class="btn btn-line btn-sm" onclick="location.reload()">Retry</button>`;
    document.body.appendChild(bar);
  };
  document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", show) : show();
}
function applyMe() {
  if (!live) return;
  wallet = me ? me.address : null;
  $$("[data-connect]").forEach(b => { if (b.dataset.keepText == null) b.textContent = wallet ? short(wallet) : "Connect wallet"; });
  walletSubs.forEach(f => f(wallet));
  if (me) { balance = parseFloat(me.credits); $$("[data-balance]").forEach(e => e.textContent = me.credits); }
  else $$("[data-balance]").forEach(e => e.textContent = "—");
}
async function refreshMe() { if (!live) return null; try { me = await api("/v1/me", { quiet: true }); } catch (e) { me = null; } applyMe(); return me; }
async function signIn() {
  if (!window.ethereum) { toast("No browser wallet found. Install MetaMask or Rabby.", "i-warn"); return null; }
  const [addr] = await window.ethereum.request({ method: "eth_requestAccounts" });
  if (!addr) throw new Error("No account");
  const n = await api("/v1/auth/nonce?address=" + encodeURIComponent(addr));
  const signature = await window.ethereum.request({ method: "personal_sign", params: [n.message, addr] });
  await api("/v1/auth/verify", { method: "POST", body: { message: n.message, signature } });
  await refreshMe();
  toast("Signed in as " + short(wallet));
  return me;
}
async function signOut() { if (live) { try { await api("/v1/auth/logout", { method: "POST", quiet: true }); } catch (e) {} me = null; applyMe(); } }
async function ensureChain() {
  if (!config || !window.ethereum) return;
  const hex = "0x" + config.chain.id.toString(16);
  const cur = await window.ethereum.request({ method: "eth_chainId" });
  if (cur && parseInt(cur, 16) === config.chain.id) return;
  try { await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hex }] }); }
  catch (e) {
    const unknown = e && (e.code === 4902 || /unrecognized|not added/i.test(e.message || ""));
    if (unknown && config.chain.rpcUrl) {
      await window.ethereum.request({ method: "wallet_addEthereumChain", params: [{ chainId: hex, chainName: config.chain.name, rpcUrls: [config.chain.rpcUrl], nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 }, blockExplorerUrls: config.chain.explorer ? [config.chain.explorer] : [] }] });
    } else throw e;
  }
}

function openConnect() {
  if (wallet) {
    $("#wmBody").innerHTML = `<div class="card" style="margin-top:6px"><div class="lbl">${live ? "Signed in" : "Connected"}</div><div class="mono" style="margin-top:8px;word-break:break-all;font-size:13px">${wallet}</div>${live && me ? `<div class="small muted" style="margin-top:8px">Balance: ${me.credits} credits</div>` : ""}</div>
      <div class="row mt"><a href="overview.html" class="btn btn-dark" style="flex:1">Open dashboard</a><button class="btn btn-danger" id="wmOut">${live ? "Sign out" : "Disconnect"}</button></div>`;
    $("#wmOut").onclick = async () => { if (live) await signOut(); else setWallet(null); wm.classList.remove("open"); toast(live ? "Signed out" : "Wallet disconnected"); setTimeout(() => location.reload(), 500); };
  }
  wm.classList.add("open");
}
wm.addEventListener("click", async e => {
  if (e.target === wm || e.target.closest("[data-close]")) return wm.classList.remove("open");
  const o = e.target.closest("[data-w]"); if (!o) return;
  if (o.dataset.w === "wc") { toast("WalletConnect needs a project ID. See Docs → Get started.", "i-info"); return; }
  if (!window.ethereum) { toast("No browser wallet found. Install MetaMask or Rabby.", "i-warn"); return; }
  const small = o.querySelector("small"), was = small.textContent;
  try {
    await ready;
    if (live) {
      small.textContent = "Sign the message…";
      await signIn(); wm.classList.remove("open");
      document.dispatchEvent(new CustomEvent("tensora:auth"));
    } else {
      small.textContent = "Waiting…";
      const [a] = await window.ethereum.request({ method: "eth_requestAccounts" });
      setWallet(a); wm.classList.remove("open"); toast("Connected " + short(a));
    }
  } catch (err) { if (!(err instanceof ApiError)) toast(err && err.code === 4001 ? "Request was rejected in the wallet" : "Connection was cancelled", "i-warn"); }
  small.textContent = was;
});
document.addEventListener("click", e => { if (e.target.closest("[data-connect]")) { e.preventDefault(); openConnect(); } });
addEventListener("keydown", e => { if (e.key === "Escape") $$(".modal-bg.open").forEach(m => m.classList.remove("open")); });
setWallet(wallet);

/* ---------- saldo demo ---------- */
let balance = store.get("balance", 24.228);
function setBalance(v) { balance = Math.max(0, v); store.set("balance", balance); $$("[data-balance]").forEach(e => e.textContent = fmt(balance, 4)); }
setBalance(balance);
function spend(cost, label) {
  if (live) { toast("Live mode: use the real flow on this page.", "i-info"); return false; }
  if (cost > balance) { toast("Not enough credits. Top up in Billing.", "i-warn"); return false; }
  setBalance(balance - cost);
  const h = store.get("activity", []); h.unshift({ t: Date.now(), label, cost }); store.set("activity", h.slice(0, 50));
  return true;
}

/* ---------- support chat ---------- */
if (!$("#chat") && !document.body.hasAttribute("data-nochat")) {
  document.body.insertAdjacentHTML("beforeend", `<div class="chat" id="chat"><div class="spread"><b style="font-size:14px;font-weight:600">${CONFIG.NAME} Support</b><button class="x" data-closechat style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;color:var(--ink-2)">${svg("i-x")}</button></div>
    <div class="msgs" id="msgs"><div class="bubble">Hi! Ask me about credits, GPUs, payments, or agents.</div></div>
    <form id="chatF"><input class="inp" id="chatIn" placeholder="Type a question…" autocomplete="off"><button class="btn btn-dark btn-sm" type="submit">Send</button></form></div>
    <button class="support" id="supportBtn">${svg("i-chat")}<span>Support</span></button>`);
}
const ANSWERS = [
  [/credit|price|cost|harga/i, `One credit pays for $1 of outputs and rentals at listed prices. At launch a credit costs 0.70 USDC, so everything is 30% off. See <a href="docs.html#credits">Docs → Credits</a>.`],
  [/pay|usdc|hype|khype|buy|deposit|top ?up/i, `Top up in <a href="billing.html">Billing</a> with USDC or HYPE on Elysium. kHYPE and UBTC are coming later.`],
  [/gpu|rent|instance|ssh|jupyter/i, `Pick a GPU in the <a href="marketplace.html">Marketplace</a>. Every instance has SSH and Jupyter and is billed per second.`],
  [/agent|x402|mcp|api/i, `Agents can pay per request with x402 or connect once over MCP. Keys live in <a href="api.html">API &amp; x402</a>.`],
  [/refund|fail/i, `If a GPU does not start within 10 minutes you are not charged for it. Unused credits can be refunded from Billing.`],
  [/token|contract|burn|earn/i, `$${CONFIG.TICKER} has not launched and no contract address is published. Burns and Earn are planned for after launch. See <a href="docs.html#token">Docs → $TSRA token</a>.`]
];
document.addEventListener("click", e => {
  if (e.target.closest("#supportBtn")) $("#chat").classList.toggle("open");
  if (e.target.closest("[data-closechat]")) $("#chat").classList.remove("open");
});
const chatF = $("#chatF");
if (chatF) chatF.addEventListener("submit", e => {
  e.preventDefault(); const q = $("#chatIn").value.trim(); if (!q) return;
  const m = $("#msgs"); const me = document.createElement("div"); me.className = "bubble me"; me.textContent = q; m.appendChild(me);
  $("#chatIn").value = ""; const typing = document.createElement("div"); typing.className = "bubble"; typing.style.padding = 0; typing.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; m.appendChild(typing); m.scrollTop = 1e6;
  setTimeout(() => { const a = ANSWERS.find(([r]) => r.test(q)); typing.style.padding = ""; typing.innerHTML = a ? a[1] : `I could not find that yet. Read the <a href="docs.html">Docs</a> or email ${CONFIG.SUPPORT_EMAIL}.`; typing.querySelectorAll("a").forEach(x => x.style.color = "var(--g1)"); m.scrollTop = 1e6; }, 900);
});

/* ---------- chart (SVG area/line/bar) ---------- */
function chart(el, data, o = {}) {
  const W = el.clientWidth || 600, H = o.h || 220, P = { l: 44, r: 12, t: 14, b: 26 };
  const max = (o.max || Math.max(...data.map(d => d.v))) * 1.1 || 1;
  const x = i => P.l + i * (W - P.l - P.r) / Math.max(1, data.length - 1), y = v => H - P.b - v / max * (H - P.t - P.b);
  const id = "cg" + Math.random().toString(36).slice(2, 7);
  const ticks = [0, .25, .5, .75, 1].map(f => f * max);
  const tf = o.tick || (v => v >= 1e6 ? +(v / 1e6).toFixed(v < 1e7 ? 2 : 1) + "M" : v >= 1e3 ? +(v / 1e3).toFixed(v < 1e4 ? 1 : 0) + "K" : +v.toFixed(v < 10 ? 2 : 0) + "");
  let body = "";
  if (o.type === "bar") {
    const bw = Math.max(2, (W - P.l - P.r) / data.length * .62);
    body = data.map((d, i) => `<rect x="${P.l + i * (W - P.l - P.r) / data.length}" y="${y(d.v)}" width="${bw}" height="${H - P.b - y(d.v)}" rx="2" fill="url(#${id})"/>`).join("");
  } else {
    const pts = data.map((d, i) => [x(i), y(d.v)]);
    const line = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join(" ");
    body = `<path d="${line} L${x(data.length - 1)} ${H - P.b} L${P.l} ${H - P.b} Z" fill="url(#${id})" opacity=".35"/><path d="${line}" fill="none" stroke="${o.color || "#00c99a"}" stroke-width="2" stroke-linejoin="round" class="cl"/>`;
  }
  const labels = (o.labels || []).map(([i, t]) => `<text class="ax" x="${o.type === "bar" ? P.l + i * (W - P.l - P.r) / data.length : x(i)}" y="${H - 6}" text-anchor="middle">${t}</text>`).join("");
  el.style.position = "relative";
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" style="height:${H}px" preserveAspectRatio="none"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="${o.color || "#00c99a"}"/><stop offset="1" stop-color="${o.color || "#00c99a"}" stop-opacity="${o.type === "bar" ? .35 : 0}"/></linearGradient></defs>
    ${ticks.map(t => `<line class="grid" x1="${P.l}" x2="${W - P.r}" y1="${y(t)}" y2="${y(t)}"/><text class="ax" x="${P.l - 8}" y="${y(t) + 4}" text-anchor="end">${tf(t)}</text>`).join("")}
    ${body}${labels}<line class="hov" x1="0" x2="0" y1="${P.t}" y2="${H - P.b}" stroke="rgba(255,255,255,.25)" opacity="0"/></svg><div class="chart-tip"></div>`;
  const s = el.querySelector("svg"), tip = el.querySelector(".chart-tip"), hv = el.querySelector(".hov");
  const path = el.querySelector(".cl"); if (path) { const L = path.getTotalLength(); path.style.strokeDasharray = L; path.style.strokeDashoffset = L; path.getBoundingClientRect(); path.style.transition = "stroke-dashoffset 1.4s ease"; path.style.strokeDashoffset = 0; }
  s.addEventListener("mousemove", e => {
    const r = s.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    const i = Math.max(0, Math.min(data.length - 1, Math.round((px - P.l) / (W - P.l - P.r) * (data.length - (o.type === "bar" ? 1 : 1)))));
    const d = data[i]; hv.setAttribute("x1", x(i)); hv.setAttribute("x2", x(i)); hv.setAttribute("opacity", 1);
    tip.innerHTML = `<b>${(o.fmt || (v => fmt(v)))(d.v)}</b> <span class="muted">${d.l || ""}</span>`; tip.style.opacity = 1;
    tip.style.left = Math.min(r.width - 140, Math.max(0, e.clientX - r.left + 10)) + "px"; tip.style.top = "6px";
  });
  s.addEventListener("mouseleave", () => { tip.style.opacity = 0; hv.setAttribute("opacity", 0); });
}

/* ---------- seg control generic ---------- */
document.addEventListener("click", e => {
  const b = e.target.closest(".seg button"); if (!b) return;
  $$("button", b.parentElement).forEach(x => x.classList.toggle("on", x === b));
});

/* ---------- ekspor ---------- */
window.V = { CONFIG, GPUS, MODELS, DISCOUNT, $, $$, svg, money, fmt, icoFor, rnd, hex, short, store, toast, codeBlock, chart, reveal,
  get wallet() { return wallet; }, onWallet, openConnect, get balance() { return balance; }, setBalance, spend,
  api, ApiError, ready, get live() { return live; }, get config() { return config; }, get me() { return me; }, refreshMe, signIn, signOut, ensureChain, clearWalletSubs };
})();
