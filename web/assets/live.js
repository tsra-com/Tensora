/* =====================================================================
   TENSORA — live mode
   Runs after each page's own script. When the site is served by the
   Tensora server (V.live), the page body is replaced with views that use
   the real API. When there is no backend (opened as a file / static host)
   nothing here runs and the demo pages stay as they are.
   ===================================================================== */
(function () {
const V = window.V; if (!V) return;
const page = document.body.dataset.page || "";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
// Onchain column for a sealed root: explorer link once posted, otherwise whether posting is switched on.
const rootTx = tx => {
  if (tx && /^0x[0-9a-fA-F]{64}$/.test(tx)) {
    const ex = V.config && V.config.chain && V.config.chain.explorer ? V.config.chain.explorer.replace(/\/$/, "") + "/tx/" + tx : null;
    return ex ? `<a href="${esc(ex)}" target="_blank" rel="noopener" style="color:var(--g1)">${esc(V.short(tx))}</a>` : esc(V.short(tx));
  }
  if (tx) return "onchain";
  return V.config && V.config.receipts && V.config.receipts.onchain ? "posting…" : "not yet (coming next)";
};
const when = iso => iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—";
const svg = V.svg, api = V.api;
const T = V.CONFIG.TICKER;
const ZERO_CA = /^0x0{40}$/i;
const SOON = `Rolling out — paying with $${T} is not switched on yet.`;
// The contract is public (V.CONFIG.CONTRACT); the server flag only adds its own copy of the address.
const tokenLaunched = () => !ZERO_CA.test(V.CONFIG.CONTRACT || "") || !!(V.live && V.config && V.config.token && V.config.token.launched);

/* ---------- token placeholders (both modes) ---------- */
function tokenNotice() {
  if (tokenLaunched()) return;
  const ca = $("#copyCa"), txt = $("#caTxt");
  if (ca && txt) {
    const fresh = ca.cloneNode(false); // drop the old copy handler
    fresh.className = ca.className; fresh.disabled = true; fresh.style.cursor = "default";
    fresh.innerHTML = `<span>${esc(SOON)}</span>`;
    ca.replaceWith(fresh);
  }
}

/* ---------- helpers ---------- */
function stopDemoTimers() { const top = setTimeout(() => {}, 0); for (let i = 1; i <= top; i++) { clearInterval(i); clearTimeout(i); } }
function container() { return $(".app-main") || $("main.page .wrap"); }
function mount(html) { const m = container(); if (!m) return null; m.innerHTML = html; V.reveal(); return m; }
const appHead = (title, sub, actions = "") => `<div class="spread" style="margin-bottom:22px;align-items:flex-end"><div><h1>${title}</h1><p class="muted">${sub}</p></div><div class="row">${actions}</div></div>`;
const pubHead = (eyebrow, title, sub) => `<div class="page-head"><span class="eyebrow grad">${eyebrow}</span><h1>${title}</h1><p class="lead">${sub}</p></div>`;
const notice = (msg, warn = true) => `<div class="callout${warn ? " warn" : ""}">${svg(warn ? "i-warn" : "i-info")}<div>${msg}</div></div>`;
const empty = (icon, title, text, cta = "") => `<div class="empty"><div class="ic">${svg(icon)}</div><h3>${title}</h3><p>${text}</p>${cta ? `<div class="mt">${cta}</div>` : ""}</div>`;
const errMsg = e => e && e.code === "provider_not_configured" ? "This provider is not connected on the server yet. The operator must add its API key." :
  e && e.code === "token_not_launched" ? SOON : e && e.code === "insufficient_credits" ? "Not enough credits. Top up in Billing." : (e && e.message) || "Something went wrong.";
const statusBadge = s => { const m = { completed: "live", running: "live", ready: "live", paid: "live", failed: "err", terminated: "err", rejected: "err", stopped: "plan", pending: "plan", starting: "next", queued: "next", creating: "next" }; return `<span class="badge-s ${m[s] || "next"}">${esc(s)}</span>`; };
const credits = v => `${esc(v)} <span class="muted small">credits</span>`;
const usdPx = v => { const n = Number(v); return !isFinite(n) ? "—" : n >= 0.01 ? n.toFixed(4) : n.toPrecision(3); };
const fmtTok = v => { const n = Number(v); return !isFinite(n) ? esc(v) : n.toLocaleString(undefined, { maximumFractionDigits: 2 }); };
const TX_URL = h => `${String(V.config.chain.explorer || "").replace(/\/$/, "")}/tx/${h}`;
/* $TSRA holder tier: one line for Overview and Settings. */
function tierHtml(me) {
  const p = me.perks || {};
  if (!p.enabled) return `<p class="small muted">Holder perks are not switched on yet: the operator has not published tiers.</p>`;
  if (p.error) return `<p class="small muted">Your $${esc(T)} balance could not be read right now.</p>`;
  if (!p.tier) return `<p>No tier yet. You hold <b>${fmtTok(p.balance || 0)}</b> $${esc(T)}.${(V.config.perks && V.config.perks.tiers[0]) ? ` The first tier starts at ${fmtTok(V.config.perks.tiers[0].min)} $${esc(T)}.` : ""}</p>`;
  return `<p><span class="badge-s live">${esc(p.tier)}</span> You hold <b>${fmtTok(p.balance)}</b> $${esc(T)}: ${p.discountPct}% off outputs, GPU time and serverless${p.freeImagesPerDay ? `, ${p.freeImagesLeft} of ${p.freeImagesPerDay} free images left today` : ""}.</p><p class="small muted">Balance is read from the chain and cached for up to 10 minutes.</p>`;
}
function gate(title, sub) {
  if (V.me) return true;
  mount(appHead(title, sub) + `<div class="card center rv" style="padding:56px 20px"><div class="ic" style="margin:0 auto 16px">${svg("i-wallet")}</div><h3>Sign in with your wallet</h3><p style="max-width:440px;margin:6px auto 20px">Your wallet is your ${esc(V.config.brand)} account. Signing in costs no gas and moves no funds.</p><button class="btn btn-dark" data-connect>Connect wallet</button></div>`);
  return false;
}
document.addEventListener("tensora:auth", () => location.reload());
function modal(html) {
  const bg = document.createElement("div"); bg.className = "modal-bg"; bg.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  document.body.appendChild(bg); requestAnimationFrame(() => bg.classList.add("open"));
  const close = () => { bg.classList.remove("open"); setTimeout(() => bg.remove(), 250); };
  bg.addEventListener("click", e => { if (e.target === bg || e.target.closest("[data-lmclose]")) close(); });
  return { el: bg, close };
}
function mediaFor(url, type) {
  const u = esc(url), ext = (url.split("?")[0].split(".").pop() || "").toLowerCase();
  if (type === "video" || ["mp4", "webm", "mov"].includes(ext)) return `<video src="${u}" controls playsinline style="width:100%;border-radius:12px;display:block"></video>`;
  if (type === "voice" || ["mp3", "wav", "ogg", "m4a"].includes(ext)) return `<audio src="${u}" controls style="width:100%"></audio>`;
  if (type === "3d" || ["glb", "gltf", "obj"].includes(ext)) return `<a class="btn btn-line" href="${u}" target="_blank" rel="noopener">${svg("i-download")}Download 3D asset (.${esc(ext || "glb")})</a>`;
  return `<a href="${u}" target="_blank" rel="noopener"><img src="${u}" alt="Output" style="width:100%;border-radius:12px;display:block" loading="lazy"></a>`;
}
async function pollOutput(id, onTick) {
  const t0 = Date.now();
  while (Date.now() - t0 < 15 * 60 * 1000) {
    const o = await api("/v1/outputs/" + encodeURIComponent(id), { quiet: true });
    onTick && onTick(o);
    if (o.status === "completed" || o.status === "failed") return o;
    await new Promise(r => setTimeout(r, 2500));
  }
  throw new Error("Still running after 15 minutes. Check Outputs later.");
}
const idem = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

/* =====================================================================
   PAGES
   ===================================================================== */
const R = {};

/* ---------- overview ---------- */
R.overview = async () => {
  if (!gate("Overview", "Your balance, your spend, and what is running right now.")) return;
  const [act, ins, outs] = await Promise.all([api("/v1/activity"), api("/v1/instances").catch(() => ({ instances: [] })), api("/v1/outputs").catch(() => ({ outputs: [] }))]);
  const running = ins.instances.filter(i => i.status === "running");
  const m = mount(appHead("Overview", "Your balance, your spend, and what is running right now.", `<a href="billing.html" class="btn btn-dark">Buy credits</a><a href="marketplace.html" class="btn btn-line">Rent a GPU</a>`) + `
    <div class="g4 rv">
      <div class="stat"><div class="k">Credits</div><div class="v">${esc(V.me.credits)}</div><div class="d">≈ $${(parseFloat(V.me.credits) * V.config.creditPriceUsdc).toFixed(2)} USDC at today's price</div></div>
      <div class="stat"><div class="k">Reserved</div><div class="v">${esc(V.me.reserved)}</div><div class="d">Held for outputs in progress</div></div>
      <div class="stat"><div class="k">Running GPUs</div><div class="v">${running.length}</div><div class="d">${running.reduce((a, i) => a + (i.creditsPerHour || 0), 0).toFixed(2)} credits / hr</div></div>
      <div class="stat"><div class="k">Outputs</div><div class="v">${outs.outputs.length}</div><div class="d">Most recent 100</div></div>
    </div>
    <div class="card flat rv mt"><div class="card-head"><h3>$${esc(T)} holder tier</h3><a href="settings.html" class="btn btn-line btn-sm">Details</a></div>${tierHtml(V.me)}</div>
    <div class="g2 mt">
      <div class="card flat rv"><div class="card-head"><h3>Running instances</h3><a href="instances.html" class="btn btn-line btn-sm">Manage</a></div>
        ${running.length ? running.map(i => `<div class="list-row">${V.gpuBadge(i.gpu)}<div><div>${esc(i.gpu)}</div><div class="sub">since ${when(i.runningSince)}</div></div><div class="price">${esc(i.creditsPerHour)} / hr</div></div>`).join("") : empty("i-server", "Nothing running", "Rent a GPU from the marketplace when you need one.", `<a href="marketplace.html" class="btn btn-line btn-sm">Open marketplace</a>`)}</div>
      <div class="card flat rv"><div class="card-head"><h3>Recent outputs</h3><a href="outputs.html" class="btn btn-line btn-sm">All outputs</a></div>
        ${outs.outputs.length ? outs.outputs.slice(0, 5).map(o => `<div class="list-row"><span>${svg("i-spark")}</span><div><div>${esc(o.model)}</div><div class="sub">${when(o.createdAt)}</div></div><div class="price">${statusBadge(o.status)}</div></div>`).join("") : empty("i-img", "No outputs yet", "Make your first image in the Playground.", `<a href="playground.html" class="btn btn-line btn-sm">Open Playground</a>`)}</div>
    </div>
    <div class="section-t"><b>Activity</b><span>Every ledger movement on your account</span></div>
    <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>When</th><th>Type</th><th>Details</th><th class="num">Credits</th></tr></thead><tbody>
      ${act.activity.length ? act.activity.map(a => `<tr><td>${when(a.at)}</td><td>${esc(a.kind)}</td><td class="muted small">${esc(Object.entries(a.meta || {}).filter(([, v]) => typeof v !== "object").slice(0, 3).map(([k, v]) => k + ": " + v).join(" · "))}</td><td class="num ${a.credits.startsWith("-") ? "down" : "up"}">${a.credits.startsWith("-") ? "" : "+"}${esc(a.credits)}</td></tr>`).join("") : `<tr><td colspan="4">${empty("i-list", "No activity yet", "Top up credits in Billing to get started.")}</td></tr>`}
    </tbody></table></div>`);
};

/* ---------- billing ---------- */
R.billing = async () => {
  if (!gate("Billing", "Credits, deposits, and refunds.")) return;
  const [info, deps, refs] = await Promise.all([api("/v1/deposits/info"), api("/v1/deposits"), api("/v1/refunds")]);
  const price = info.creditPriceUsdc;
  const m = mount(appHead("Billing", `One credit pays for $1 of listed prices and costs ${price} USDC. Balance: <b>${esc(V.me.credits)}</b> credits.`) + `
    <div class="g2">
      <div class="card rv">
        <h3>Buy credits</h3><p>Send USDC, HYPE or $${esc(T)} on ${esc(info.chainName)} (the Hyperliquid L2) from your signed-in wallet. Credits arrive after ${info.minConfirmations} confirmations.</p>
        <div class="seg mt" id="l-asset"><button data-as="usdc" class="on">USDC</button><button data-as="hype">HYPE</button><button data-as="tsra">$${esc(T)}</button><button data-as="khype" disabled title="Coming soon">kHYPE · soon</button><button data-as="ubtc" disabled title="Coming soon">UBTC · soon</button></div>
        <div id="l-anote"></div>
        <div class="field mt"><label for="l-amt" id="l-amtl">Amount (USDC)</label><input class="inp" id="l-amt" type="number" step="0.01"><span class="hint" id="l-amth"></span></div>
        <dl class="kv"><dt>You get</dt><dd id="l-get">—</dd><dt id="l-pxk" style="display:none">Price</dt><dd id="l-pxv" style="display:none">—</dd><dt>Treasury</dt><dd class="mono small">${info.treasury ? esc(V.short(info.treasury)) : "not set"}</dd></dl>
        <button class="btn btn-dark mt" id="l-send" style="width:100%">Send USDC</button>
        <p class="small muted mt" id="l-dstat"></p>
        <details class="mt"><summary class="small" style="cursor:pointer">Already sent? Claim with a transaction hash</summary>
          <div class="row mt"><input class="inp mono" id="l-txh" placeholder="0x…" style="flex:1"><button class="btn btn-line" id="l-claim">Claim</button></div></details>
      </div>
      <div class="card rv">
        <h3>Pay with $${esc(T)}</h3>${(() => {
          const ta = (info.assets || {}).tsra || {};
          if (!tokenLaunched()) return notice(esc(SOON), false);
          if (!ta.enabled) return `<p>Choose $${esc(T)} on the left once the operator switches it on.</p>` + notice(`Paying with $${esc(T)} is not switched on: ${ta.status === "price_source_not_configured" ? "the price source is not configured" : "the treasury or chain RPC is not configured"} on this server.`, false);
          return `<p>Credits are priced at the lower of the pool's spot price and its ${ta.twapMinutes}-minute average, minus ${(ta.haircut * 100).toFixed(0)}%. Payments pause while the pool holds less than $${V.fmt(ta.minPoolUsd, 0)}.</p><p class="small muted">Credits bought with $${esc(T)} are spent first. The $${esc(T)} behind spent credits is sent to the burn address in public transactions: see <a href="analytics.html" style="color:var(--g1)">Analytics</a>.</p>`;
        })()}
        <h3 class="mt2">Refund unused credits</h3><p>Unused credits go back to the wallet that bought them. Requests are paid out manually by the team.</p>
        <div class="row mt"><input class="inp" id="l-rcr" type="number" min="0.0001" step="0.0001" placeholder="Credits" style="flex:1"><button class="btn btn-line" id="l-refund">Request refund</button></div>
      </div>
    </div>
    <div class="section-t"><b>Deposits</b></div>
    <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>When</th><th>Transaction</th><th>Asset</th><th class="num">Amount</th><th class="num">USD</th><th class="num">Credits</th></tr></thead><tbody>
      ${deps.deposits.length ? deps.deposits.map(d => `<tr><td>${when(d.createdAt)}</td><td class="mono">${d.explorer ? `<a href="${esc(d.explorer)}" target="_blank" rel="noopener" style="color:var(--g1)">${esc(V.short(d.txHash))}</a>` : esc(V.short(d.txHash))}</td><td>${d.asset === "tsra" ? "$" + esc(T) : esc((d.asset || "usdc").toUpperCase())}</td><td class="num">${d.asset === "tsra" ? fmtTok(d.amount) : esc(d.amount ?? d.usdc)}</td><td class="num">${d.usd != null ? "$" + esc(Number(d.usd).toFixed(2)) : "—"}${d.priceUsd ? `<div class="small muted">@ $${esc(usdPx(d.priceUsd))}</div>` : ""}</td><td class="num up">+${esc(d.credits)}</td></tr>`).join("") : `<tr><td colspan="6">${empty("i-card", "No deposits yet", "Your deposits show up here with a link to the explorer.")}</td></tr>`}
    </tbody></table></div>
    <div class="section-t"><b>Refund requests</b></div>
    <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>When</th><th>Status</th><th class="num">Credits</th><th class="num">USDC</th><th>Payout</th></tr></thead><tbody>
      ${refs.refunds.length ? refs.refunds.map(r => `<tr><td>${when(r.createdAt)}</td><td>${statusBadge(r.status)}</td><td class="num">${esc(r.credits)}</td><td class="num">${esc(r.usdc)}</td><td class="mono">${r.payoutTx ? esc(V.short(r.payoutTx)) : "—"}</td></tr>`).join("") : `<tr><td colspan="5">${empty("i-refresh", "No refund requests", "Request a refund of unused credits above.")}</td></tr>`}
    </tbody></table></div>`);
  const amt = $("#l-amt", m), get = $("#l-get", m), dstat = $("#l-dstat", m), sendBtn = $("#l-send", m), claimBtn = $("#l-claim", m);
  const A = info.assets || { usdc: { enabled: info.enabled }, hype: { enabled: false } };
  let asset = "usdc", hypeUsd = null, tsraUsd = null;
  async function loadTsraPrice() {
    tsraUsd = null;
    try {
      const q = await api("/v1/token/price", { quiet: true });
      if (q.ok) { tsraUsd = q.priceUsd; $("#l-pxv", m).textContent = `$${usdPx(q.priceUsd)} (min of spot $${usdPx(q.spotUsd)} and ${q.twapMinutes}-min avg $${usdPx(q.twapUsd)}, − ${(q.haircut * 100).toFixed(0)}%)`; }
      else $("#l-pxv", m).textContent = q.message || "unavailable right now";
    } catch (e) { $("#l-pxv", m).textContent = "unavailable right now"; }
    upd();
  }
  async function loadHypePrice() {
    try {
      const q = await api("/v1/deposits/hype-price", { quiet: true });
      hypeUsd = q.priceUsd;
      $("#l-pxv", m).textContent = `$${q.priceUsd.toFixed(4)} (Hyperliquid mid $${q.mid.toFixed(4)} − ${(q.haircut * 100).toFixed(1)}%)`;
    } catch (e) { hypeUsd = null; $("#l-pxv", m).textContent = "unavailable right now"; }
    upd();
  }
  function upd() {
    const v = parseFloat(amt.value) || 0;
    const px = asset === "hype" ? hypeUsd : asset === "tsra" ? tsraUsd : 1;
    const usd = px ? v * px : null;
    get.textContent = usd == null ? "—" : (Math.floor(usd / price * 10000) / 10000).toFixed(4) + " credits" + (asset !== "usdc" ? ` (≈ $${usd.toFixed(2)})` : "");
  }
  function setAsset(a) {
    asset = a;
    $$("#l-asset button", m).forEach(b => b.classList.toggle("on", b.dataset.as === a));
    const on = !!(A[a] && A[a].enabled);
    sendBtn.disabled = claimBtn.disabled = !on;
    const label = a === "hype" ? "HYPE" : a === "tsra" ? "$" + T : "USDC";
    sendBtn.textContent = "Send " + label;
    $("#l-amtl", m).textContent = `Amount (${label})`;
    $("#l-pxk", m).style.display = $("#l-pxv", m).style.display = a === "usdc" ? "none" : "";
    $("#l-pxk", m).textContent = label + " price";
    if (a === "tsra") {
      amt.min = "1"; amt.removeAttribute("max"); amt.step = "1"; amt.value = "1000000";
      $("#l-amth", m).textContent = `Worth between ${info.minUsdc} and ${info.maxUsdc} USD. Priced from the onchain pool when you claim.`;
      $("#l-pxv", m).textContent = "—";
      if (on) loadTsraPrice();
    } else if (a === "hype") {
      amt.min = "0.01"; amt.removeAttribute("max"); amt.step = "0.01"; amt.value = "1";
      $("#l-amth", m).textContent = `Worth between ${info.minUsdc} and ${info.maxUsdc} USD. Priced with the Hyperliquid mid when you claim. Send directly from your wallet, not through a contract.`;
      if (on) loadHypePrice();
    } else {
      amt.min = info.minUsdc; amt.max = info.maxUsdc; amt.step = "0.01"; amt.value = Math.max(info.minUsdc, 20);
      $("#l-amth", m).textContent = `Between ${info.minUsdc} and ${info.maxUsdc} USDC.`;
    }
    $("#l-anote", m).innerHTML = on ? "" : notice(a === "tsra" ? (A.tsra && A.tsra.status === "price_source_not_configured" ? `Paying with $${esc(T)} is not switched on: the price source is not configured on this server.` : A.tsra && A.tsra.status === "token_not_launched" ? esc(SOON) : `$${esc(T)} deposits are not open on this server yet: the operator has not set the treasury address.`) : a === "hype" ? "HYPE deposits are not open on this server yet: the operator has not set the treasury address." : "USDC deposits are not open on this server yet: the operator has not set the USDC and treasury addresses.");
    upd();
  }
  $$("#l-asset button", m).forEach(b => b.onclick = () => { if (!b.disabled) setAsset(b.dataset.as); });
  amt.oninput = upd; setAsset("usdc");
  async function claim(txHash) {
    for (let i = 0; i < 60; i++) {
      try {
        const r = await api("/v1/deposits", { method: "POST", body: { txHash, asset }, quiet: true, timeout: 30000 });
        V.toast(`+${r.credited} credits`); await V.refreshMe(); setTimeout(() => location.reload(), 900); return;
      } catch (e) {
        if (e.code === "not_confirmed") { dstat.textContent = `Waiting for ${info.minConfirmations} confirmations… (${i + 1})`; await new Promise(r => setTimeout(r, 6000)); continue; }
        if (e.code === "price_unavailable") { dstat.textContent = `The ${asset === "tsra" ? "$" + T : "HYPE"} price is unavailable right now. Your tokens are in the treasury; claim again in a minute with the transaction hash.`; return; }
        if (["price_warming_up", "price_unsafe"].includes(e.code)) { dstat.textContent = e.message + " Your $" + T + " is in the treasury; claim again later with the transaction hash."; return; }
        dstat.textContent = errMsg(e); V.toast(errMsg(e), "i-warn"); return;
      }
    }
    dstat.textContent = "Still not confirmed. Claim again later with the transaction hash.";
  }
  const toUnits = (v, dec) => { const [w, f = ""] = String(v).split("."); return BigInt(w || "0") * 10n ** BigInt(dec) + BigInt((f + "0".repeat(dec)).slice(0, dec) || "0"); };
  sendBtn.onclick = async () => {
    const v = parseFloat(amt.value);
    if (asset === "usdc" && !(v >= info.minUsdc && v <= info.maxUsdc)) return V.toast(`Enter between ${info.minUsdc} and ${info.maxUsdc} USDC.`, "i-warn");
    if (asset === "hype" && !(v > 0)) return V.toast("Enter an amount of HYPE.", "i-warn");
    if (asset === "hype" && hypeUsd && v * hypeUsd < info.minUsdc) return V.toast(`The minimum deposit is worth ${info.minUsdc} USD.`, "i-warn");
    if (asset === "tsra" && !(v > 0)) return V.toast(`Enter an amount of $${T}.`, "i-warn");
    if (asset === "tsra" && !tsraUsd) return V.toast(`The $${T} price is not available right now, so nothing was sent. Try again in a few minutes.`, "i-warn");
    if (asset === "tsra" && v * tsraUsd < info.minUsdc) return V.toast(`The minimum deposit is worth ${info.minUsdc} USD.`, "i-warn");
    const wp = V.provider(); if (!wp) return V.toast("No browser wallet found. Open this page in your wallet app.", "i-warn");
    try {
      await V.ensureChain();
      const accts = (await wp.request({ method: "eth_requestAccounts" })) || [];
      let from = accts.find(x => x.toLowerCase() === V.me.address.toLowerCase());
      if (!from) {
        // The wallet's active account is not the one this page signed in with (common after switching
        // accounts in Bitget, OKX or MetaMask). Credits go to the account that sends, so offer to sign in
        // again as the wallet's current account instead of failing.
        const cur = accts[0];
        if (!cur) return V.toast("Unlock your wallet and try again.", "i-warn");
        if (cur.toLowerCase() === info.treasury.toLowerCase()) { dstat.textContent = `Your wallet is on the treasury (${V.short(cur)}). Switch to ${V.short(V.me.address)}: the treasury can't pay itself.`; return; }
        if (!confirm(`Your wallet is using ${V.short(cur)}, but you are signed in here as ${V.short(V.me.address)}.\n\nSign in as ${V.short(cur)} and send from it?`)) {
          dstat.textContent = `Switch your wallet to ${V.short(V.me.address)}, or sign in again as ${V.short(cur)}.`;
          return;
        }
        dstat.textContent = "Sign the message in your wallet…";
        await V.signIn(wp);
        if (!V.me || V.me.address.toLowerCase() !== cur.toLowerCase()) return;
        from = cur;
      }
      const erc20 = (token, dec) => ({ from, to: token, data: "0xa9059cbb" + info.treasury.slice(2).toLowerCase().padStart(64, "0") + toUnits(amt.value, dec).toString(16).padStart(64, "0") });
      const tx = asset === "hype"
        ? { from, to: info.treasury, value: "0x" + toUnits(amt.value, 18).toString(16) }
        : asset === "tsra" ? erc20(A.tsra.address, A.tsra.decimals)
        : { from, to: info.asset, data: "0xa9059cbb" + info.treasury.slice(2).toLowerCase().padStart(64, "0") + toUnits(amt.value, info.decimals).toString(16).padStart(64, "0") };
      dstat.textContent = "Confirm the transfer in your wallet…";
      const txHash = await wp.request({ method: "eth_sendTransaction", params: [tx] });
      dstat.textContent = "Sent. Waiting for confirmations…";
      await claim(txHash);
    } catch (e) { dstat.textContent = e && e.code === 4001 ? "Transfer rejected in the wallet." : errMsg(e); }
  };
  claimBtn.onclick = () => { const h = $("#l-txh", m).value.trim(); if (!/^0x[0-9a-fA-F]{64}$/.test(h)) return V.toast("Paste a valid transaction hash.", "i-warn"); claim(h); };
  $("#l-refund", m).onclick = async () => {
    const c = $("#l-rcr", m).value.trim(); if (!(parseFloat(c) > 0)) return V.toast("Enter the credits to refund.", "i-warn");
    try { await api("/v1/refunds", { method: "POST", body: { credits: c } }); V.toast("Refund requested"); setTimeout(() => location.reload(), 800); } catch (e) {}
  };
};

/* ---------- API keys ---------- */
R.api = async () => {
  if (!gate("API & x402", "Keys for your code and agents, with budgets and a kill switch.")) return;
  const draw = async () => {
    const { keys } = await api("/v1/api-keys");
    const base = location.origin;
    const m = mount(appHead("API &amp; x402", "Keys for your code and agents, with budgets and a kill switch.") + `
      <div class="card rv"><h3>Create a key</h3><p>The key is shown once. Caps are in credits; leave empty for no cap.</p>
        <div class="g3 mt"><div class="field"><label for="l-kn">Name</label><input class="inp" id="l-kn" maxlength="60" placeholder="My agent"></div>
        <div class="field"><label for="l-kd">Daily cap</label><input class="inp" id="l-kd" type="number" min="0" step="0.01" placeholder="No cap"></div>
        <div class="field"><label for="l-kt">Total cap</label><input class="inp" id="l-kt" type="number" min="0" step="0.01" placeholder="No cap"></div></div>
        <button class="btn btn-dark" id="l-kc">${svg("i-plus")}Create key</button></div>
      <div class="section-t"><b>Your keys</b><span>${keys.length} active</span></div>
      <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>Name</th><th>Key</th><th>Daily cap</th><th>Total cap</th><th>Running</th><th>Last used</th><th></th></tr></thead><tbody>
        ${keys.length ? keys.map(k => `<tr data-lid="${esc(k.id)}"><td>${esc(k.name)}</td><td class="mono">${esc(k.prefix)}…</td>
          <td><input class="inp" data-lcap="dailyCap" type="number" min="0" step="0.01" value="${k.dailyCap == null ? "" : esc(parseFloat(k.dailyCap))}" placeholder="None" style="width:110px;padding:7px 9px"></td>
          <td><input class="inp" data-lcap="totalCap" type="number" min="0" step="0.01" value="${k.totalCap == null ? "" : esc(parseFloat(k.totalCap))}" placeholder="None" style="width:110px;padding:7px 9px"></td>
          <td><label class="switch" title="Kill switch"><input type="checkbox" data-lkill ${k.killed ? "" : "checked"}><span></span></label></td>
          <td class="small muted">${when(k.lastUsedAt)}</td>
          <td class="num"><button class="btn btn-line btn-sm" data-lsave>Save</button> <button class="btn btn-danger btn-sm" data-lrevoke>Revoke</button></td></tr>`).join("") : `<tr><td colspan="7">${empty("i-key", "No keys yet", "Create a key above to call the API or connect an agent over MCP.")}</td></tr>`}
      </tbody></table></div>
      <div class="section-t"><b>Use it</b></div>
      <div class="g2 rv">
        <div class="card"><h3>REST</h3>${V.codeBlock(esc(`curl ${base}/v1/outputs \\\n  -H "Authorization: Bearer tsra_live_..." \\\n  -H "Content-Type: application/json" \\\n  -d '{"model":"flux-schnell","prompt":"a mint wave"}'`), "bash")}</div>
        <div class="card"><h3>MCP</h3>${V.codeBlock(esc(JSON.stringify({ mcpServers: { tensora: { type: "http", url: base + "/mcp", headers: { Authorization: "Bearer tsra_live_..." } } } }, null, 2)), "json")}</div>
      </div>
      <div class="card rv mt"><h3>x402 (no account)</h3><p>${V.config.x402 ? `x402 is live on <code class="i">${esc(V.config.x402.network)}</code>. Call <code class="i">POST /v1/x402/outputs</code>, receive a 402 with the price, sign one payment, and retry.` : "x402 is not enabled on this server yet. The operator must configure a facilitator."}</p></div>`);
    $("#l-kc", m).onclick = async () => {
      const name = $("#l-kn", m).value.trim(); if (!name) return V.toast("Give the key a name.", "i-warn");
      const cap = id => { const v = $(id, m).value.trim(); return v === "" ? null : Number(v); };
      try {
        const k = await api("/v1/api-keys", { method: "POST", body: { name, dailyCap: cap("#l-kd"), totalCap: cap("#l-kt") } });
        const md = modal(`<div class="spread"><h3>Your new key</h3><button class="x" data-lmclose>${svg("i-x")}</button></div><p class="small muted" style="margin:8px 0 12px">Copy it now. It is shown only once.</p>${V.codeBlock(esc(k.key))}<button class="btn btn-dark" data-lmclose style="width:100%">I stored it</button>`);
        md.el.addEventListener("click", e => { if (e.target.closest("[data-lmclose]")) draw(); });
      } catch (e) {}
    };
    $$("tr[data-lid]", m).forEach(tr => {
      const id = tr.dataset.lid;
      $("[data-lsave]", tr).onclick = async () => {
        const body = {}; $$("[data-lcap]", tr).forEach(i => body[i.dataset.lcap] = i.value.trim() === "" ? null : Number(i.value));
        try { await api("/v1/api-keys/" + id, { method: "PATCH", body }); V.toast("Caps saved"); } catch (e) {}
      };
      $("[data-lkill]", tr).onchange = async e => {
        try { await api("/v1/api-keys/" + id, { method: "PATCH", body: { killed: !e.target.checked } }); V.toast(e.target.checked ? "Key re-enabled" : "Kill switch on: key stopped"); } catch (er) { e.target.checked = !e.target.checked; }
      };
      $("[data-lrevoke]", tr).onclick = async () => { if (!confirm("Revoke this key? Agents using it stop working at once.")) return; try { await api("/v1/api-keys/" + id, { method: "DELETE" }); V.toast("Key revoked"); draw(); } catch (e) {} };
    });
  };
  await draw();
};

/* ---------- settings ---------- */
R.settings = async () => {
  if (!gate("Settings", "Your wallet, your defaults, and your data.")) return;
  const s = V.me.settings || {}, n = s.notifications || {};
  const NOTI = [["lowBalance", "Low balance", "When credits drop under 5."], ["instanceStopped", "Instance stopped", "When a GPU stops on its own (idle, budget, balance)."], ["outputFailed", "Output failed", "When an output fails and credits are released."], ["weeklySummary", "Weekly summary", "Spend and usage every Monday."]];
  const m = mount(appHead("Settings", "Your wallet, your defaults, and your data.") + `
    <div class="g2">
      <div class="card rv"><h3>Wallet</h3><p>This wallet is your account.</p><div class="mono small mt" style="word-break:break-all">${esc(V.me.address)}</div>${V.me.admin ? `<span class="badge-s live mt" style="display:inline-flex">Admin</span>` : ""}<div class="row mt"><button class="btn btn-danger" id="l-out">Sign out</button></div></div>
      <div class="card rv"><h3>Default routing</h3><p>Your saved preference. Using it to pick a GPU for you automatically is coming next.</p>
        <div class="seg mt" id="l-route">${["cheapest", "fastest", "secure"].map(r => `<button data-lr="${r}" class="${(s.routing || "cheapest") === r ? "on" : ""}">${r[0].toUpperCase() + r.slice(1)}</button>`).join("")}</div></div>
    </div>
    <div class="card rv mt"><h3>$${esc(T)} holder tier</h3>${tierHtml(V.me)}${V.config.perks ? `<div class="tbl-wrap mt"><table class="tbl"><thead><tr><th>Tier</th><th class="num">Hold at least</th><th class="num">Discount</th><th class="num">Free images / day</th></tr></thead><tbody>${V.config.perks.tiers.map(t => `<tr><td>${esc(t.name)}</td><td class="num">${fmtTok(t.min)} $${esc(T)}</td><td class="num">${t.discountPct}%</td><td class="num">${t.freeImagesPerDay}</td></tr>`).join("")}</tbody></table></div>` : ""}</div>
    ${V.me.admin ? `<div class="card rv mt" id="l-burns"><h3>Admin: $${esc(T)} burns</h3><p class="muted">Loading…</p></div>` : ""}
    <div class="card rv mt"><h3>Notifications</h3>${NOTI.map(([k, t, d]) => `<div class="spread" style="padding:12px 0;border-bottom:1px solid var(--border)"><div><div>${t}</div><div class="small muted">${d}</div></div><label class="switch"><input type="checkbox" data-ln="${k}" ${n[k] ? "checked" : ""}><span></span></label></div>`).join("")}</div>
    <div class="card rv mt"><h3>Your data</h3><p>Download your account data as JSON: profile, activity, API keys (without secrets), SSH keys, deposits, refunds, outputs, and instances.</p><button class="btn btn-line mt" id="l-exp">${svg("i-download")}Export JSON</button></div>`);
  $("#l-out", m).onclick = async () => { await V.signOut(); location.href = "index.html"; };
  if (V.me.admin) adminBurns($("#l-burns", m));
  $$("#l-route button", m).forEach(b => b.addEventListener("click", async () => { try { await api("/v1/settings", { method: "PATCH", body: { routing: b.dataset.lr } }); V.toast("Routing set to " + b.dataset.lr); } catch (e) {} }));
  $$("[data-ln]", m).forEach(i => i.onchange = async () => { try { await api("/v1/settings", { method: "PATCH", body: { notifications: { [i.dataset.ln]: i.checked } } }); V.toast("Saved"); } catch (e) { i.checked = !i.checked; } });
  $("#l-exp", m).onclick = async () => {
    const parts = ["me", "activity", "api-keys", "ssh-keys", "deposits", "refunds", "outputs", "instances"];
    const data = {}; for (const p of parts) { try { data[p] = await api("/v1/" + p, { quiet: true }); } catch (e) { data[p] = { error: e.code }; } }
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })); a.download = "tensora-account.json"; a.click();
  };
};

/* Admin: the server holds no keys. The admin sends the pending $TSRA from the treasury wallet to the burn
   address with their own wallet; the server then verifies that transaction onchain. */
async function adminBurns(box) {
  let a;
  try { a = await api("/v1/admin/burns", { quiet: true }); } catch (e) { box.innerHTML = `<h3>Admin: $${esc(T)} burns</h3>` + notice(esc(errMsg(e))); return; }
  const pending = BigInt(a.pendingRaw || "0");
  box.innerHTML = `<h3>Admin: $${esc(T)} burns</h3>
    <p>Credits bought with $${esc(T)} are spent first; every hour the $${esc(T)} behind spent credits is queued here. Burned so far: <b>${fmtTok(a.burned)}</b> $${esc(T)}.</p>
    <dl class="kv"><dt>Pending</dt><dd><b>${fmtTok(a.pending)}</b> $${esc(T)} in ${a.pendingBatches} batch${a.pendingBatches === 1 ? "" : "es"}</dd><dt>Send from</dt><dd class="mono small">${a.treasury ? esc(a.treasury) : "treasury not set"}</dd><dt>Send to</dt><dd class="mono small">${esc(a.burnAddress)}</dd></dl>
    <div class="row mt"><button class="btn btn-dark" id="l-bnow" ${pending > 0n && a.treasury && a.token ? "" : "disabled"}>${svg("i-spark")}Burn now</button><button class="btn btn-line" id="l-brun">Queue spent $${esc(T)} now</button></div>
    <p class="small muted mt" id="l-bst">Connect the treasury wallet. "Burn now" asks it to send exactly the pending amount to the burn address, then submits the transaction hash for verification.</p>
    <details class="mt"><summary class="small" style="cursor:pointer">Burned from another app? Submit the transaction hash</summary><div class="row mt"><input class="inp mono" id="l-bh" placeholder="0x…" style="flex:1"><button class="btn btn-line" id="l-bsub">Verify burn</button></div></details>
    <div class="tbl-wrap mt"><table class="tbl"><thead><tr><th>Batch</th><th>Status</th><th class="num">$${esc(T)}</th><th class="num">Credits</th><th>Created</th><th>Burn tx</th></tr></thead><tbody>
      ${a.batches.length ? a.batches.map(b => `<tr><td>#${esc(b.id)}</td><td>${statusBadge(b.status)}</td><td class="num">${fmtTok(b.tsra)}</td><td class="num">${esc(b.credits)}</td><td>${when(b.createdAt)}</td><td class="mono small">${b.burnTx ? `<a href="${esc(TX_URL(b.burnTx))}" target="_blank" rel="noopener" style="color:var(--g1)">${esc(V.short(b.burnTx))}</a>` : "—"}</td></tr>`).join("") : `<tr><td colspan="6">${empty("i-list", "No batches yet", "Batches appear after credits bought with $" + esc(T) + " are spent.")}</td></tr>`}
    </tbody></table></div>`;
  const st = $("#l-bst", box);
  const submit = async (txHash) => {
    for (let i = 0; i < 40; i++) {
      try { const r = await api("/v1/admin/burns", { method: "POST", body: { txHash }, quiet: true, timeout: 30000 }); V.toast(`Burn verified: ${r.burned} $${T}`); return adminBurns(box); }
      catch (e) {
        if (e.code === "not_confirmed" || e.status === 404) { st.textContent = `Waiting for confirmations… (${i + 1})`; await new Promise(r => setTimeout(r, 6000)); continue; }
        st.textContent = errMsg(e); return;
      }
    }
    st.textContent = "Still not confirmed. Submit the transaction hash again later.";
  };
  $("#l-brun", box).onclick = async () => { try { const r = await api("/v1/admin/burns/run", { method: "POST" }); V.toast(r.batch ? "New batch queued" : "Nothing new to queue"); adminBurns(box); } catch (e) {} };
  $("#l-bsub", box).onclick = () => { const h = $("#l-bh", box).value.trim(); if (!/^0x[0-9a-fA-F]{64}$/.test(h)) return V.toast("Paste a valid transaction hash.", "i-warn"); submit(h); };
  $("#l-bnow", box).onclick = async () => {
    const wp = V.provider(); if (!wp) return V.toast("No browser wallet found.", "i-warn");
    try {
      await V.ensureChain();
      const [from] = await wp.request({ method: "eth_requestAccounts" });
      if (from.toLowerCase() !== a.treasury.toLowerCase()) { st.textContent = `Switch your wallet to the treasury (${V.short(a.treasury)}) to send the burn.`; return; }
      const data = "0xa9059cbb" + a.burnAddress.slice(2).toLowerCase().padStart(64, "0") + pending.toString(16).padStart(64, "0");
      st.textContent = `Confirm sending ${a.pending} $${T} to the burn address in your wallet…`;
      const txHash = await wp.request({ method: "eth_sendTransaction", params: [{ from, to: a.token, data }] });
      st.textContent = "Sent. Verifying onchain…";
      await submit(txHash);
    } catch (e) { st.textContent = e && e.code === 4001 ? "Rejected in the wallet." : errMsg(e); }
  };
}

/* ---------- instances ---------- */
R.instances = async () => {
  if (!gate("My instances", "GPUs you are renting, billed per second.")) return;
  const draw = async () => {
    const { instances } = await api("/v1/instances");
    const m = mount(appHead("My instances", "GPUs you are renting, billed per second while running.", `<a href="marketplace.html" class="btn btn-dark">${svg("i-plus")}Rent a GPU</a>`) +
      (V.config.providers.gpus ? "" : notice("GPU rental is not live on this server yet: the operator has not connected the GPU provider.")) +
      (instances.length ? `<div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>GPU</th><th>Status</th><th>Since</th><th class="num">Rate</th><th class="num">Charged</th><th>Access</th><th></th></tr></thead><tbody>
      ${instances.map(i => {
        const ssh = i.ssh ? Object.values(i.ssh).filter(Boolean).map(x => typeof x === "string" ? x : JSON.stringify(x)) : [];
        return `<tr data-lid="${esc(i.id)}"><td>${esc(i.gpu)}${i.count > 1 ? " × " + i.count : ""}<div class="small muted">${esc(i.stopReason ? "stopped: " + i.stopReason : i.providerStatus || "")}</div></td><td>${statusBadge(i.status)}</td><td class="small">${when(i.runningSince || i.createdAt)}</td>
        <td class="num">${i.creditsPerHour != null ? esc(i.creditsPerHour) + " / hr" : "—"}</td><td class="num">${esc(i.charged)}</td>
        <td class="small">${ssh.map(x => `<button class="btn btn-line btn-sm" data-copy="${esc(x)}" title="${esc(x)}">${svg("i-terminal")}SSH</button>`).join(" ")} ${i.jupyter ? `<a class="btn btn-line btn-sm" href="${esc(i.jupyter)}" target="_blank" rel="noopener">Jupyter</a>` : ""}</td>
        <td class="num">${i.status === "running" ? `<button class="btn btn-line btn-sm" data-lact="stop">Stop</button>` : ""}${i.status === "stopped" ? `<button class="btn btn-line btn-sm" data-lact="start">Start</button>` : ""}${i.status !== "terminated" ? ` <button class="btn btn-danger btn-sm" data-lact="terminate">Terminate</button>` : ""}</td></tr>`;
      }).join("")}</tbody></table></div>` : `<div class="card rv">${empty("i-server", "No instances yet", "Rent a GPU with SSH and Jupyter. You pay only for the seconds it runs.", `<a href="marketplace.html" class="btn btn-dark">Open marketplace</a>`)}</div>`));
    $$("[data-lact]", m).forEach(b => b.onclick = async () => {
      const id = b.closest("tr").dataset.lid, act = b.dataset.lact;
      if (act === "terminate" && !confirm("Terminate this instance? Its disk is wiped.")) return;
      b.disabled = true; try { await api(`/v1/instances/${id}/${act}`, { method: "POST" }); V.toast("Instance " + (act === "stop" ? "stopping" : act === "start" ? "starting" : "terminated")); } catch (e) {} draw();
    });
  };
  await draw();
  setInterval(() => draw().catch(() => {}), 15000);
};

/* ---------- SSH keys ---------- */
R["ssh-keys"] = async () => {
  if (!gate("SSH keys", "Public keys added to every new instance.")) return;
  const draw = async () => {
    const { keys } = await api("/v1/ssh-keys");
    const m = mount(appHead("SSH keys", "Public keys added to every new instance. Never paste a private key.") + `
      <div class="card rv"><h3>Add a key</h3><div class="field mt"><label for="l-sn">Name</label><input class="inp" id="l-sn" maxlength="60" placeholder="Laptop"></div>
        <div class="field"><label for="l-sk">Public key</label><textarea class="ta mono" id="l-sk" placeholder="ssh-ed25519 AAAA… you@laptop"></textarea><span class="hint">ed25519, RSA (2048+), or ECDSA. Find it with <code class="i">cat ~/.ssh/id_ed25519.pub</code>.</span></div>
        <button class="btn btn-dark" id="l-sa">${svg("i-plus")}Add key</button></div>
      <div class="section-t"><b>Your keys</b><span>${keys.length}</span></div>
      <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>Name</th><th>Type</th><th>Fingerprint</th><th>Added</th><th></th></tr></thead><tbody>
        ${keys.length ? keys.map(k => `<tr data-lid="${esc(k.id)}"><td>${esc(k.name)}</td><td class="mono">${esc(k.type)}</td><td class="mono small">${esc(k.fingerprint)}</td><td class="small">${when(k.createdAt)}</td><td class="num"><button class="btn btn-danger btn-sm" data-ldel>Delete</button></td></tr>`).join("") : `<tr><td colspan="5">${empty("i-terminal", "No SSH keys", "Add one so you can connect to your instances.")}</td></tr>`}
      </tbody></table></div>
      <div class="card rv mt"><h3>Make a key</h3>${V.codeBlock(esc('ssh-keygen -t ed25519 -C "you@tensora"\ncat ~/.ssh/id_ed25519.pub'), "bash")}</div>`);
    $("#l-sa", m).onclick = async () => {
      const name = $("#l-sn", m).value.trim(), publicKey = $("#l-sk", m).value.trim();
      if (!name || !publicKey) return V.toast("Name and public key are required.", "i-warn");
      try { await api("/v1/ssh-keys", { method: "POST", body: { name, publicKey } }); V.toast("Key added"); draw(); } catch (e) {}
    };
    $$("[data-ldel]", m).forEach(b => b.onclick = async () => { if (!confirm("Delete this key?")) return; try { await api("/v1/ssh-keys/" + b.closest("tr").dataset.lid, { method: "DELETE" }); V.toast("Key deleted"); draw(); } catch (e) {} });
  };
  await draw();
};

/* ---------- catalog ---------- */
R.catalog = async () => {
  const { models } = await api("/v1/models");
  const types = ["all", ...new Set(models.map(x => x.type))];
  const m = mount(pubHead("Catalog", "Every model, <span class=\"grad\">priced per output</span>", "Ready media models paid from your credits. Prices are live from the server.") +
    (V.config.providers.models ? "" : notice("Outputs are not live on this server yet: the operator has not connected the model provider.")) + `
    <div class="row rv" style="margin:6px 0 18px"><div class="seg" id="l-ft">${types.map((t, i) => `<button data-lt="${t}" class="${i ? "" : "on"}">${t === "all" ? "All" : t === "3d" ? "3D" : t[0].toUpperCase() + t.slice(1)}</button>`).join("")}</div>
      <input class="inp" id="l-q" placeholder="Search models" style="max-width:260px;margin-left:auto"></div>
    <div class="g3" id="l-grid"></div>`);
  const icon = t => ({ image: "i-img", video: "i-vid", voice: "i-voice", "3d": "i-3d" })[t] || "i-layers";
  let ft = "all";
  const draw = () => {
    const q = $("#l-q", m).value.toLowerCase();
    $("#l-grid", m).innerHTML = models.filter(x => (ft === "all" || x.type === ft) && (x.name + x.id + x.description).toLowerCase().includes(q)).map(x => `
      <div class="card hover"><div class="spread"><div class="ic" style="margin:0">${svg(icon(x.type))}</div>${x.enabled ? `<span class="badge-s live">Available</span>` : `<span class="badge-s plan">Coming soon</span>`}</div>
      <h3 class="mt">${esc(x.name)}</h3><p>${esc(x.description || "")}</p>
      <div class="spread mt"><div><b>${esc(x.credits)}</b> <span class="small muted">credits / ${esc(x.unit)}</span><div class="small muted">≈ $${esc(x.usdc)} USDC</div></div>
      ${x.enabled ? `<a class="btn btn-line btn-sm" href="${x.type === "3d" ? "3d.html" : "playground.html?model=" + encodeURIComponent(x.id)}">Try</a>` : `<button class="btn btn-line btn-sm" disabled>Soon</button>`}</div>
      <div class="mono small muted mt">${esc(x.id)}</div></div>`).join("") || `<div class="card">${empty("i-search", "No models match", "Try another filter.")}</div>`;
  };
  $$("#l-ft button", m).forEach(b => b.addEventListener("click", () => { ft = b.dataset.lt; draw(); }));
  $("#l-q", m).oninput = draw; draw();
};

/* ---------- marketplace ---------- */
R.marketplace = async () => {
  let gpus;
  try { ({ gpus } = await api("/v1/gpus", { quiet: true })); }
  catch (e) {
    mount(pubHead("GPUs", "GPU <span class=\"grad\">marketplace</span>", "Rent a whole NVIDIA GPU with SSH and Jupyter, billed by the second in credits.") +
      `<div class="card rv center" style="padding:56px 20px"><div class="ic" style="margin:0 auto 16px">${svg("i-gpu")}</div><h3>${e.code === "provider_not_configured" ? "GPU rental is launching soon" : "GPU list unavailable"}</h3><p style="max-width:520px;margin:6px auto 18px">${esc(e.code === "provider_not_configured" ? "The GPU provider is not connected on this server yet. Live prices and availability appear here as soon as it is." : errMsg(e))}</p><a href="docs.html#rent-gpu" class="btn btn-line">How GPU rental works</a></div>`);
    return;
  }
  const m = mount(pubHead("GPUs", "GPU <span class=\"grad\">marketplace</span>", "Live prices and availability. Billed per second while running, stopped when idle, refunded if it never starts.") + `
    <div class="row rv" style="margin-bottom:16px"><div class="seg" id="l-vr">${[0, 24, 48, 80, 141].map((v, i) => `<button data-lv="${v}" class="${i ? "" : "on"}">${v ? v + " GB+" : "Any"}</button>`).join("")}</div><input class="inp" id="l-q" placeholder="Search GPU" style="max-width:240px;margin-left:auto"></div>
    <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>GPU</th><th>VRAM</th><th>Availability</th><th class="num">Credits / hr</th><th class="num">≈ USDC / hr</th><th class="num">Per second</th><th></th></tr></thead><tbody id="l-rows"></tbody></table></div>`);
  let minV = 0;
  const draw = () => {
    const q = $("#l-q", m).value.toLowerCase();
    const list = gpus.filter(g => (g.vram || 0) >= minV && (g.name + g.id).toLowerCase().includes(q));
    $("#l-rows", m).innerHTML = list.map(g => `<tr><td><span class="gpu-cell">${V.gpuBadge(g.name)}${esc(g.name)}</span></td><td>${esc(g.vram)} GB</td><td>${g.availability == null ? `<span class="muted small">checked at rent</span>` : statusBadge(String(g.availability).toLowerCase())}</td><td class="num">${esc(g.creditsPerHour)}</td><td class="num">$${esc(g.usdcPerHour)}</td><td class="num mono">${esc(g.creditsPerSecond)}</td><td class="num"><button class="btn btn-dark btn-sm" data-lrent="${esc(g.id)}">Rent</button></td></tr>`).join("") || `<tr><td colspan="7">${empty("i-search", "No GPU matches", "Lower the VRAM filter.")}</td></tr>`;
    $$("[data-lrent]", m).forEach(b => b.onclick = () => rent(gpus.find(g => g.id === b.dataset.lrent)));
  };
  const rent = g => {
    if (!V.me) return V.openConnect();
    const md = modal(`<div class="spread"><h3>Rent ${esc(g.name)}</h3><button class="x" data-lmclose>${svg("i-x")}</button></div>
      <dl class="kv mt"><dt>Rate</dt><dd>${esc(g.creditsPerHour)} credits / hr</dd><dt>VRAM</dt><dd>${esc(g.vram)} GB</dd></dl>
      <div class="field mt"><label>Disk</label><select class="sel" id="l-dg"><option value="20">20 GB</option><option value="50" selected>50 GB</option><option value="100">100 GB</option><option value="200">200 GB</option></select></div>
      <div class="field"><label>Name</label><input class="inp" id="l-nm" maxlength="60" placeholder="training-run"></div>
      <p class="small muted">Your SSH keys are added to the instance. The disk is wiped when it is terminated.</p>
      <button class="btn btn-dark mt" id="l-go" style="width:100%">Rent and start</button>`);
    $("#l-go", md.el).onclick = async () => {
      const b = $("#l-go", md.el); b.disabled = true; b.textContent = "Starting…";
      try { await api("/v1/instances", { method: "POST", body: { gpu: g.id, diskGb: Number($("#l-dg", md.el).value), name: $("#l-nm", md.el).value.trim() || undefined } }); V.toast("Instance starting"); location.href = "instances.html"; }
      catch (e) { b.disabled = false; b.textContent = "Rent and start"; }
    };
  };
  $$("#l-vr button", m).forEach(b => b.addEventListener("click", () => { minV = Number(b.dataset.lv); draw(); }));
  $("#l-q", m).oninput = draw; draw();
};

/* ---------- playground & 3D ---------- */
function outputPage({ title, sub, filter, fields, afterFields }) {
  return async () => {
    if (!gate(title, sub)) return;
    const { models } = await api("/v1/models");
    const list = models.filter(filter);
    const want = new URLSearchParams(location.search).get("model");
    const m = mount(appHead(title, sub, `<a href="catalog.html" class="btn btn-line">Browse models</a>`) +
      (V.config.providers.models ? "" : notice("Outputs are not live on this server yet: the operator has not connected the model provider. Requests will be refused without charging you.")) + `
      <div class="g2" style="align-items:start">
        <div class="card rv">
          <div class="field"><label for="l-md">Model</label><select class="sel" id="l-md">${list.map(x => `<option value="${esc(x.id)}" ${x.enabled ? "" : "disabled"} ${x.id === want ? "selected" : ""}>${esc(x.name)} — ${esc(x.credits)} cr / ${esc(x.unit)}${x.enabled ? "" : " (coming soon)"}</option>`).join("")}</select><span class="hint" id="l-mdesc"></span></div>
          <div id="l-fields"></div>
          <dl class="kv mt"><dt>Price</dt><dd id="l-qt">—</dd><dt>Balance</dt><dd>${esc(V.me.credits)} credits</dd></dl>
          <button class="btn btn-dark mt" id="l-gen" style="width:100%">${svg("i-spark")}Generate</button>
        </div>
        <div class="card rv" id="l-out"><h3>Your output</h3>${empty("i-spark", "Nothing yet", "Results from the model appear here.")}</div>
      </div>`);
    const md = $("#l-md", m), out = $("#l-out", m), qt = $("#l-qt", m);
    if (!list.find(x => x.id === md.value && x.enabled)) { const f = list.find(x => x.enabled); if (f) md.value = f.id; }
    const cur = () => list.find(x => x.id === md.value);
    const body = () => { const b = { model: md.value }; $$("[data-lf]", m).forEach(i => { const v = i.value.trim(); if (v !== "") b[i.dataset.lf] = i.type === "number" || i.dataset.lnum ? Number(v) : v; }); return b; };
    let qtTimer;
    const quote = () => { clearTimeout(qtTimer); qtTimer = setTimeout(async () => { try { const q = await api("/v1/outputs/quote", { method: "POST", body: body(), quiet: true }); qt.textContent = `${q.credits} credits`; } catch (e) { qt.textContent = e.code === "bad_request" ? "—" : errMsg(e); } }, 350); };
    const drawFields = () => { const x = cur(); if (!x) return; $("#l-mdesc", m).textContent = x.description || ""; $("#l-fields", m).innerHTML = fields(x); $$("[data-lf]", m).forEach(i => i.addEventListener("input", quote)); if (afterFields) afterFields(m, quote); quote(); };
    md.onchange = drawFields; drawFields();
    $("#l-gen", m).onclick = async () => {
      const g = $("#l-gen", m); g.disabled = true;
      out.innerHTML = `<h3>Your output</h3><div class="empty"><div class="spinner" style="margin:0 auto 14px;width:22px;height:22px"></div><p id="l-ps">Submitting…</p></div>`;
      try {
        const o = await api("/v1/outputs", { method: "POST", body: body(), headers: { "Idempotency-Key": idem() }, quiet: true });
        const done = await pollOutput(o.id, x => { const p = $("#l-ps", out); if (p) p.textContent = `Status: ${x.status}`; });
        await V.refreshMe();
        if (done.status === "failed") out.innerHTML = `<h3>Your output</h3>${notice("The model failed: " + esc(done.error || "unknown error") + ". Your reserved credits were released.")}`;
        else out.innerHTML = `<h3>Your output</h3><div class="mt" style="display:grid;gap:10px">${done.urls.map(u => mediaFor(u, cur().type)).join("")}</div><dl class="kv mt"><dt>Charged</dt><dd>${esc(done.credits)} credits</dd><dt>Receipt</dt><dd>${done.receipt ? `<a href="receipts.html?id=${encodeURIComponent(done.receipt)}" style="color:var(--g1)">${esc(String(done.receipt).slice(0, 12))}…</a>` : "—"}</dd></dl>`;
      } catch (e) { out.innerHTML = `<h3>Your output</h3>${notice(esc(errMsg(e)))}`; }
      g.disabled = false;
    };
  };
}
R.playground = outputPage({
  title: "Playground", sub: "Make images, video, and voice from a prompt. Paid per output from your credits.",
  filter: x => x.type !== "3d",
  fields: x => x.type === "voice"
    ? `<div class="field"><label for="l-tx">Text</label><textarea class="ta" id="l-tx" data-lf="text" maxlength="5000" placeholder="Welcome to Tensora, the onchain GPU cloud."></textarea><span class="hint">Priced per 1,000 characters.</span></div>`
    : `<div class="field"><label for="l-pr">Prompt</label><textarea class="ta" id="l-pr" data-lf="prompt" maxlength="2000" placeholder="A studio photo of a GPU on a marble table, soft mint light"></textarea></div>` +
      (x.type === "image" ? `<div class="g2"><div class="field"><label>Size</label><select class="sel" data-lf="image_size"><option value="square_hd">Square HD</option><option value="square">Square</option><option value="landscape_16_9">Wide 16:9</option><option value="landscape_4_3">Wide 4:3</option><option value="portrait_16_9">Tall 9:16</option><option value="portrait_4_3">Tall 3:4</option></select></div><div class="field"><label>Images</label><select class="sel" data-lf="num_images" data-lnum="1"><option>1</option><option>2</option><option>3</option><option>4</option></select></div></div>` : "") +
      (x.type === "video" ? `<div class="field"><label>Duration</label><select class="sel" data-lf="duration" data-lnum="1"><option value="5">5 seconds</option><option value="10">10 seconds</option><option value="15">15 seconds</option></select></div>` : "")
});
R["3d"] = outputPage({
  title: "3D", sub: "Turn one image into a textured 3D asset (GLB).",
  filter: x => x.type === "3d",
  fields: () => `<div class="field"><label>Image</label>
      <label id="l-drop" class="card" style="display:block;border-style:dashed;text-align:center;padding:26px 14px;cursor:pointer">
        <input type="file" id="l-file" accept="image/png,image/jpeg,image/webp" style="display:none">
        <div id="l-dropin"><div class="ic" style="margin:0 auto 10px">${svg("i-upload")}</div><b>Drop an image or tap to choose</b><div class="small muted mt">PNG, JPEG or WebP, up to 10 MB. One object on a plain background works best.</div></div>
      </label>
      <span class="hint" id="l-upst"></span></div>
    <div class="field"><label for="l-iu">Or paste an image URL</label><input class="inp" id="l-iu" data-lf="image_url" type="url" placeholder="https://…/object.png"></div>`,
  afterFields: (m, quote) => {
    const drop = $("#l-drop", m), file = $("#l-file", m), st = $("#l-upst", m), iu = $("#l-iu", m), inner = $("#l-dropin", m);
    if (!drop) return;
    async function send(f) {
      if (!f) return;
      if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return V.toast("Use a PNG, JPEG or WebP image.", "i-warn");
      if (f.size > 10 * 1024 * 1024) return V.toast("Images are limited to 10 MB.", "i-warn");
      st.textContent = "Uploading…";
      try {
        const res = await fetch("/v1/uploads", { method: "POST", body: f, credentials: "include", headers: { "Content-Type": f.type } });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) throw (j.error || { message: `Upload failed (${res.status})` });
        iu.value = j.url; st.textContent = `Uploaded ${(j.bytes / 1024).toFixed(0)} KB.`;
        inner.innerHTML = `<img src="${esc(URL.createObjectURL(f))}" alt="" style="max-height:180px;max-width:100%;border-radius:10px"><div class="small muted mt">${esc(f.name)} · tap to replace</div>`;
        quote();
      } catch (e) { st.textContent = errMsg(e); V.toast(errMsg(e), "i-warn"); }
    }
    file.onchange = () => send(file.files[0]);
    ["dragenter", "dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.style.borderColor = "var(--g1)"; }));
    ["dragleave", "drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.style.borderColor = ""; }));
    drop.addEventListener("drop", e => send(e.dataTransfer.files[0]));
    if (!V.config.providers.uploads) st.textContent = "Uploads need the model provider to be connected on the server. You can still paste a public image URL.";
  }
});


/* ---------- outputs ---------- */
R.outputs = async () => {
  if (!gate("Outputs", "Everything you made, with its price and receipt.")) return;
  const [{ outputs }, { models }] = await Promise.all([api("/v1/outputs"), api("/v1/models")]);
  const typeOf = id => (models.find(x => x.id === id) || {}).type;
  mount(appHead("Outputs", "Everything you made, with its price and receipt.", `<a href="playground.html" class="btn btn-dark">${svg("i-spark")}New output</a>`) +
    (outputs.length ? `<div class="g3">${outputs.map(o => `<div class="card rv"><div class="spread"><b>${esc(o.model)}</b>${statusBadge(o.status)}</div>
      <div class="mt">${o.status === "completed" && o.urls.length ? mediaFor(o.urls[0], typeOf(o.model)) : `<p class="small muted">${esc(o.error || (o.status === "failed" ? "Failed, credits released." : "In progress…"))}</p>`}</div>
      <p class="small muted mt">${esc((o.input && (o.input.prompt || o.input.text)) || "").slice(0, 140)}</p>
      <div class="spread small mt"><span>${when(o.createdAt)}</span><span>${esc(o.credits)} cr</span></div>
      ${o.receipt ? `<a class="small" style="color:var(--g1)" href="receipts.html?id=${encodeURIComponent(o.receipt)}">View receipt</a>` : ""}</div>`).join("")}</div>`
      : `<div class="card rv">${empty("i-img", "No outputs yet", "Make an image, a clip, or a voice file in the Playground.", `<a href="playground.html" class="btn btn-dark">Open Playground</a>`)}</div>`));
};

/* ---------- serverless (Runpod Serverless) ---------- */
R.serverless = async () => {
  if (!gate("Serverless", "Run your own model behind one endpoint, billed per second of execution.")) return;
  const live = V.config.providers.serverless;
  let pools = [];
  if (live) { try { pools = (await api("/v1/serverless/pools", { quiet: true })).pools; } catch (e) { pools = []; } }
  const draw = async () => {
    const { endpoints } = await api("/v1/serverless");
    const base = location.origin;
    const m = mount(appHead("Serverless", "Run your own model behind one endpoint, billed per second of execution.") +
      (live ? "" : notice("Serverless is not live on this server yet: the operator has not connected the GPU provider. Nothing can be deployed or charged.")) + `
      <div class="g2" style="align-items:start">
        <div class="card rv"><h3>Deploy an endpoint</h3><p>Workers scale to zero when idle, so an unused endpoint costs nothing. You pay per execution second at the pool's rate.</p>
          <div class="seg mt" id="l-src"><button data-src="huggingface" class="on">Hugging Face model (vLLM)</button><button data-src="image">Container image</button></div>
          <div class="field mt" id="l-fm"><label for="l-model">Model</label><input class="inp mono" id="l-model" placeholder="Qwen/Qwen2.5-0.5B-Instruct"><span class="hint">A Hugging Face repo id. Served with Runpod's official vLLM worker (OpenAI-compatible input).</span></div>
          <div class="field mt" id="l-fi" style="display:none"><label for="l-image">Image</label><input class="inp mono" id="l-image" placeholder="yourname/worker:1.0"><span class="hint">A public image that runs a Runpod queue worker (runpod.serverless.start).</span></div>
          <div class="g2"><div class="field"><label for="l-pool">GPU pool</label><select class="sel" id="l-pool">${pools.length ? pools.map(p => `<option value="${esc(p.id)}">${esc(p.id)} · ${esc(p.vramGb)} GB · ${esc(p.creditsPerHour)} cr/h</option>`).join("") : `<option value="">${live ? "No pools available" : "Provider not connected"}</option>`}</select></div>
          <div class="field"><label for="l-wmax">Max workers</label><select class="sel" id="l-wmax"><option>1</option><option>2</option><option>3</option></select></div></div>
          <div class="field"><label for="l-name">Name</label><input class="inp" id="l-name" maxlength="60" placeholder="my-endpoint"></div>
          <button class="btn btn-dark" id="l-dep" style="width:100%" ${live && pools.length ? "" : "disabled"}>${svg("i-plus")}Deploy</button>
          <p class="small muted mt">A minimum balance of about one minute of the pool's rate is needed to start a job. Cold starts can take a few minutes the first time a model loads.</p>
        </div>
        <div class="card rv"><h3>Call it</h3><p>Use your API key. Jobs return an id you can poll; finished jobs show their execution time, charge and receipt.</p>
          ${V.codeBlock(esc(`curl ${base}/v1/serverless/ENDPOINT_ID/runsync \\\n  -H "Authorization: Bearer tsra_live_..." \\\n  -H "Content-Type: application/json" \\\n  -d '{"input":{"messages":[{"role":"user","content":"Hello"}]}}'`), "bash")}
          ${V.codeBlock(esc(`# async\ncurl -X POST ${base}/v1/serverless/ENDPOINT_ID/run -H "Authorization: Bearer tsra_live_..." -d '{"input":{...}}'\ncurl ${base}/v1/serverless/jobs/JOB_ID -H "Authorization: Bearer tsra_live_..."`), "bash")}
        </div>
      </div>
      <div class="section-t"><b>Your endpoints</b><span>${endpoints.length}</span></div>
      ${endpoints.length ? `<div class="g2">${endpoints.map(e => `<div class="card rv" data-ep="${esc(e.id)}"><div class="spread"><b>${esc(e.name)}</b>${statusBadge(e.status === "active" ? "ready" : e.status)}</div>
        <dl class="kv mt"><dt>Endpoint id</dt><dd class="mono small">${esc(e.id)}</dd><dt>Source</dt><dd class="small">${esc(e.model || e.image)}</dd><dt>Pool</dt><dd>${esc(e.gpuPool)} · up to ${esc(e.workersMax)} workers</dd><dt>Rate</dt><dd>${esc(e.creditsPerSecond)} cr/s</dd><dt>Charged</dt><dd>${esc(e.chargedTotal)} cr</dd></dl>
        <div class="field mt"><label>Test input (JSON)</label><textarea class="ta mono" data-ein style="min-height:80px">${esc(JSON.stringify(e.model ? { messages: [{ role: "user", content: "Say hello in five words." }] } : { prompt: "hello" }, null, 2))}</textarea></div>
        <div class="row"><button class="btn btn-dark btn-sm" data-erun>${svg("i-play")}Run</button><button class="btn btn-line btn-sm" data-ejobs>Jobs</button><button class="btn btn-danger btn-sm" data-edel style="margin-left:auto">${svg("i-trash")}Delete</button></div>
        <div data-eout class="mt"></div></div>`).join("")}</div>`
        : `<div class="card rv">${empty("i-layers", "No endpoints yet", "Deploy a Hugging Face model or your own worker image above.")}</div>`}`);
    let src = "huggingface";
    $$("#l-src button", m).forEach(b => b.onclick = () => { src = b.dataset.src; $$("#l-src button", m).forEach(x => x.classList.toggle("on", x === b)); $("#l-fm", m).style.display = src === "huggingface" ? "" : "none"; $("#l-fi", m).style.display = src === "image" ? "" : "none"; });
    $("#l-dep", m).onclick = async () => {
      const body = { source: src, gpuPool: $("#l-pool", m).value, workersMax: Number($("#l-wmax", m).value), name: $("#l-name", m).value.trim() || undefined };
      if (src === "huggingface") body.model = $("#l-model", m).value.trim(); else body.image = $("#l-image", m).value.trim();
      const b = $("#l-dep", m); b.disabled = true;
      try { await api("/v1/serverless", { method: "POST", body }); V.toast("Endpoint deployed"); await draw(); } catch (e) { V.toast(errMsg(e), "i-warn"); b.disabled = false; }
    };
    $$("[data-ep]", m).forEach(card => {
      const eid = card.dataset.ep, out = $("[data-eout]", card);
      const showJob = j => { out.innerHTML = `<dl class="kv"><dt>Job</dt><dd class="mono small">${esc(j.id)}</dd><dt>Status</dt><dd>${statusBadge(String(j.status).toLowerCase())}</dd><dt>Execution</dt><dd>${j.executionMs != null ? (j.executionMs / 1000).toFixed(2) + " s" : "—"}</dd><dt>Charged</dt><dd>${esc(j.charged)} cr</dd>${j.receipt ? `<dt>Receipt</dt><dd><a href="receipts.html?id=${encodeURIComponent(j.receipt)}" style="color:var(--g1)">${esc(j.receipt.slice(0, 12))}…</a></dd>` : ""}</dl>${j.output !== undefined ? `<pre class="code" style="padding:12px;white-space:pre-wrap;max-height:220px;overflow:auto">${esc(JSON.stringify(j.output, null, 2))}</pre>` : ""}${j.error ? notice(esc(j.error)) : ""}`; };
      $("[data-erun]", card).onclick = async () => {
        let input; try { input = JSON.parse($("[data-ein]", card).value); } catch (e) { return V.toast("Input must be valid JSON.", "i-warn"); }
        out.innerHTML = `<div class="small muted">Submitting…</div>`;
        try {
          let j = await api(`/v1/serverless/${eid}/run`, { method: "POST", body: { input }, quiet: true });
          showJob(j);
          for (let i = 0; i < 120 && !["COMPLETED", "FAILED", "CANCELLED", "TIMED_OUT"].includes(j.status); i++) { await new Promise(r => setTimeout(r, 4000)); j = await api(`/v1/serverless/jobs/${j.id}`, { quiet: true }); showJob(j); }
          await V.refreshMe();
        } catch (e) { out.innerHTML = notice(esc(errMsg(e))); }
      };
      $("[data-ejobs]", card).onclick = async () => {
        const { jobs } = await api(`/v1/serverless/${eid}/jobs`);
        out.innerHTML = jobs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>When</th><th>Status</th><th class="num">Exec</th><th class="num">Charged</th></tr></thead><tbody>${jobs.map(j => `<tr><td>${when(j.createdAt)}</td><td>${esc(j.status)}</td><td class="num">${j.executionMs != null ? (j.executionMs / 1000).toFixed(1) + " s" : "—"}</td><td class="num">${esc(j.charged)}</td></tr>`).join("")}</tbody></table></div>` : `<p class="small muted">No jobs yet.</p>`;
      };
      $("[data-edel]", card).onclick = async () => { if (!confirm("Delete this endpoint? It stops on the provider and cannot be restored.")) return; try { await api(`/v1/serverless/${eid}`, { method: "DELETE" }); V.toast("Endpoint deleted"); await draw(); } catch (e) { V.toast(errMsg(e), "i-warn"); } };
    });
  };
  await draw();
};

/* ---------- analytics ---------- */
R.analytics = async () => {
  const s = await api("/v1/stats");
  const totalOut = Object.values(s.outputsByType).reduce((a, b) => a + b, 0);
  const B = s.token && s.token.burns;
  const m = mount(pubHead("Analytics", `${esc(s.brand)} <span class="grad">in numbers</span>`, "Live figures from the Tensora server: GPU hours from receipts, outputs, wallets, and deposits.") + `
    <div class="g3 rv">
      <div class="stat"><div class="k">GPU hours rented</div><div class="v">${V.fmt(s.gpuHoursRented, 2)}</div><div class="d">${s.gpusRunningNow} GPU${s.gpusRunningNow === 1 ? "" : "s"} running now</div></div>
      <div class="stat"><div class="k">GPU credits charged</div><div class="v">${esc(s.gpuCreditsCharged)}</div><div class="d">Billed per second</div></div>
      <div class="stat"><div class="k">Outputs made</div><div class="v">${V.fmt(totalOut, 0)}</div><div class="d">Images, video, voice, and 3D</div></div>
      <div class="stat"><div class="k">Wallets</div><div class="v">${V.fmt(s.wallets, 0)}</div><div class="d">Signed in at least once</div></div>
      <div class="stat"><div class="k">Deposits</div><div class="v">${V.fmt(s.deposits.count, 0)}</div><div class="d">${esc(s.deposits.credits)} credits bought</div></div>
      <div class="stat"><div class="k">$${esc(T)} burned</div>${B ? `<div class="v">${fmtTok(B.burned)}</div><div class="d">${fmtTok(B.pending)} queued for the next burn${B.onchainFromTreasury ? ` · ${fmtTok(B.onchainFromTreasury.burned)} sent treasury → burn onchain` : ""}</div>` : `<div class="v" style="font-size:18px">${tokenLaunched() ? "—" : "Not launched"}</div><div class="d">${tokenLaunched() ? "Not reported by this server" : esc(SOON)}</div>`}</div>
    </div>
    ${B ? `<div class="section-t"><b>$${esc(T)} burns</b><span>Sent from the treasury to ${esc(V.short(B.burnAddress))}</span></div>
    <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>When</th><th class="num">$${esc(T)}</th><th>Transaction</th></tr></thead><tbody>
      ${B.burns.length ? B.burns.map(b => `<tr><td>${when(b.at)}</td><td class="num">${fmtTok(b.amount)}</td><td class="mono small"><a href="${esc(b.explorer)}" target="_blank" rel="noopener" style="color:var(--g1)">${esc(V.short(b.txHash))}</a></td></tr>`).join("") : `<tr><td colspan="3">${empty("i-spark", "No burns yet", s.token.payments === "live" ? "Burns start once credits bought with $" + esc(T) + " are spent." : "Burns start once paying with $" + esc(T) + " is switched on.")}</td></tr>`}
    </tbody></table></div>` : ""}
    <div class="g2 mt">
      <div class="card rv"><h3>Receipts per hour</h3><div id="l-ch"></div></div>
      <div class="card rv"><h3>Outputs by type</h3><div id="l-ob" class="mt"></div></div>
    </div>
    <div class="section-t"><b>Latest sealed receipt roots</b><a href="receipts.html" style="color:var(--g1)">Verify a receipt</a></div>
    <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>Hour</th><th class="num">Receipts</th><th>Merkle root</th><th>Onchain</th></tr></thead><tbody>
      ${s.latestRoots.length ? s.latestRoots.map(r => `<tr><td>${when(r.hour)}</td><td class="num">${esc(r.receipts)}</td><td class="mono small">${esc(V.short(r.root))}</td><td class="mono small">${rootTx(r.tx)}</td></tr>`).join("") : `<tr><td colspan="4">${empty("i-receipt", "No roots sealed yet", "Roots are sealed every hour once there are receipts.")}</td></tr>`}
    </tbody></table></div>
    <p class="small muted mt">Updated ${when(s.generatedAt)}.</p>`);
  const ch = $("#l-ch", m);
  if (s.receiptsPerHour.length > 1) V.chart(ch, s.receiptsPerHour.map(r => ({ v: r.receipts, l: when(r.hour) })), { type: "bar", h: 200 });
  else ch.innerHTML = empty("i-chart", "Not enough data yet", "The chart fills in as receipts come in.");
  const ob = $("#l-ob", m);
  ob.innerHTML = totalOut ? Object.entries(s.outputsByType).map(([k, v]) => `<div class="mt"><div class="spread small"><span>${esc(k)}</span><span>${v}</span></div><div class="progress mt" style="margin-top:6px"><i style="width:${(v / totalOut * 100).toFixed(1)}%"></i></div></div>`).join("") : empty("i-img", "No outputs yet", "Counts appear after the first outputs.");
};

/* ---------- receipts ---------- */
R.receipts = async () => {
  const s = await api("/v1/stats").catch(() => ({ latestRoots: [] }));
  const m = mount(pubHead("Receipts", "Every second, <span class=\"grad\">on the record</span>", "Each rental and output gets a receipt. Every hour the receipts are sealed into one Merkle root. Look one up and check its proof.") + `
    <div class="card rv"><h3>Look up a receipt</h3><div class="row mt"><input class="inp mono" id="l-rid" placeholder="Receipt ID" style="flex:1"><button class="btn btn-dark" id="l-look">${svg("i-search")}Look up</button></div><div id="l-res" class="mt"></div></div>
    <div class="section-t"><b>Latest sealed roots</b></div>
    <div class="tbl-wrap rv"><table class="tbl"><thead><tr><th>Hour</th><th class="num">Receipts</th><th>Merkle root</th><th>Onchain</th></tr></thead><tbody>
      ${s.latestRoots.length ? s.latestRoots.map(r => `<tr><td>${when(r.hour)}</td><td class="num">${esc(r.receipts)}</td><td class="mono small">${esc(r.root)}</td><td class="mono small">${rootTx(r.tx)}</td></tr>`).join("") : `<tr><td colspan="4">${empty("i-receipt", "No roots sealed yet", "Roots appear every hour once there are receipts.")}</td></tr>`}
    </tbody></table></div>`);
  const res = $("#l-res", m), rid = $("#l-rid", m);
  const look = async () => {
    const id = rid.value.trim(); if (!id) return;
    res.innerHTML = `<p class="muted small">Looking up…</p>`;
    try {
      const r = await api("/v1/receipts/" + encodeURIComponent(id), { quiet: true });
      res.innerHTML = `<dl class="kv"><dt>Leaf</dt><dd class="mono small" style="word-break:break-all">${esc(r.leaf)}</dd><dt>Root</dt><dd class="mono small" style="word-break:break-all">${esc(r.root || "not sealed yet")}</dd><dt>Sealed</dt><dd>${r.sealed ? "Yes" : "Not yet (sealed hourly)"}</dd></dl>
        ${V.codeBlock(esc(JSON.stringify(r.body, null, 2)), "json")}<button class="btn btn-line" id="l-ver" ${r.sealed ? "" : "disabled"}>${svg("i-check")}Verify Merkle proof</button><div id="l-vr" class="mt"></div>`;
      $("#l-ver", res).onclick = async () => {
        try { const v = await api("/v1/receipts/verify", { method: "POST", body: { id } }); $("#l-vr", res).innerHTML = v.valid ? `<span class="badge-s live">Verified: the receipt is in the sealed root</span>` : `<span class="badge-s err">Invalid${v.reason ? ": " + esc(v.reason) : ""}</span>`; } catch (e) {}
      };
    } catch (e) { res.innerHTML = notice(e.status === 404 ? "No receipt with this ID." : esc(errMsg(e))); }
  };
  $("#l-look", m).onclick = look; rid.addEventListener("keydown", e => { if (e.key === "Enter") look(); });
  const pre = new URLSearchParams(location.search).get("id"); if (pre) { rid.value = pre; look(); }
};

/* =====================================================================
   START
   ===================================================================== */
V.ready.then(isLive => {
  tokenNotice();
  if (!isLive) return;
  const r = R[page];
  if (!r) return;
  stopDemoTimers();
  V.clearWalletSubs();
  r().catch(e => { mount(notice("Could not load this page: " + esc(errMsg(e)))); });
});
})();
