/* $TSRA videos: shared helpers. CA and network come from ?ca=&net= (render-all.js reads brand/tsra-token.json). */
(() => {
  const q = new URLSearchParams(location.search);
  const ca = q.get("ca") || "__CA__", net = q.get("net") || "__NETWORK__";
  const label = /^elysium$/i.test(net) ? "Elysium · Hyperliquid L2" : net;
  window.TOKEN = { ca, net: label, known: ca !== "__CA__" && /^0x[0-9a-fA-F]{40}$/.test(ca), netKnown: net !== "__NETWORK__" };
})();
/* coin with the logo cube; unique gradient ids so it can sit next to the end card cube */
function coinHTML(id) {
  return `<div class="t-coin" id="${id}"><div class="t-cube">${CUBE.replace(/id="ts/g, `id="${id}_ts`).replace(/url\(#ts/g, `url(#${id}_ts`)}</div><span class="t-sym">$TSRA</span></div>`;
}
/* contract address block: real address, or a pointer to the official site until it is published */
function caHTML() {
  if (TOKEN.known) return `<div class="t-lbl">Official contract address</div><div class="t-ca" style="margin-top:14px">${TOKEN.ca}</div>${TOKEN.netKnown ? `<div class="t-lbl" style="margin-top:16px;color:#00c99a">Network · ${TOKEN.net}</div>` : ""}`;
  return `<div class="t-lbl">Contract address</div><div class="t-ca" style="margin-top:14px;font-size:36px">Announced on entertensora.com</div>`;
}
const ICON = {
  pay: '<svg viewBox="0 0 24 24"><rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/></svg>',
  burn: '<svg viewBox="0 0 24 24"><path d="M12 22c4 0 7-3 7-7 0-5-5-7-5-12-3 2-6 6-6 9-1-1-2-2-2-4-1 2-1 4-1 6 0 5 3 8 7 8z"/></svg>',
  perk: '<svg viewBox="0 0 24 24"><path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z"/></svg>',
  shield: '<svg viewBox="0 0 24 24"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
  x: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15v13H5a2 2 0 0 1-2-2V5"/><path d="M16 13h.01"/></svg>',
  chip: '<svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/></svg>',
};
/* coin spin: rotateY with a slight bob */
function spinCoin(el, t, a, turns = 1) {
  const k = eio(seg(t, a, a + 1.4));
  el.style.transform = `perspective(900px) rotateY(${(1 - k) * 360 * turns}deg) translateY(${Math.sin(t * 1.6) * 8}px)`;
}
/* "Not financial advice" line that follows the end card */
function nfa(t, a, D) { const e = document.getElementById("nfa"); if (e) e.style.opacity = eo(seg(t, a + 2, a + 2.4)) * (1 - seg(t, D - .3, D)); }
const END_SUB = "$TSRA · ENTERTENSORA.COM";
