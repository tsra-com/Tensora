#!/usr/bin/env python3
"""Writes the ten $TSRA video pages (t1..t10) from the definitions below. Run: python3 gen.py"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))

HEAD = """<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../kit.css"><link rel="stylesheet" href="tsra.css"><style>{css}</style></head><body>
"""
TAIL = """<div id="endwrap"></div>{nfa}
<div id="vig"></div><div id="grain"></div><div id="flash"></div>
<script src="../kit.js"></script><script src="tsra.js"></script>
<script>
window.DUR = {dur};
setupBg({seed});
document.getElementById("endwrap").outerHTML = endCardHTML("{tag}", END_SUB);
{setup}
function render(t) {{
  drawBg(t, {{ tide: {tide}, bandPeriod: {band} }});
{body}
  $("flash").style.opacity = Math.max(0, .4 - Math.abs(t - {end}) * 3);
  endCard(t, {end}, {dur});{nfacall}
  document.body.style.opacity = Math.min(1, seg(t, 0, .25) + .0001) * (1 - seg(t, {dur} - .25, {dur}));
}}
render(0);
</script></body></html>"""

V = {}

V["t1-sting"] = dict(dur=7, seed=101, tide=".6", band=5, end=4.6, tag="The token of Tensora", nfa=False, css="", html="""
<div class="layer" id="s1"><div id="c1slot"></div><div class="t-ticker grad" style="margin-top:40px">$TSRA</div><div class="t-sub">The token of Tensora</div></div>
""", setup='$("c1slot").outerHTML = coinHTML("c1");', body="""
  if (env($("s1"), t, .1, 4.7, { rise: 0, scale: .9 })) { spinCoin($("c1"), t, .1, 2); }
""")

V["t2-live"] = dict(dur=10, seed=102, tide=".6", band=6, end=7.4, tag="$TSRA is live", nfa=True, css=".t-capanel{width:1320px;padding:40px 48px;margin-top:44px}", html="""
<div class="layer" id="s1"><span class="t-badge t-live" id="lv"><i></i>Live</span><div class="t-h" style="margin-top:30px"><span class="grad">$TSRA</span> is live.</div><div class="t-p">The token of Tensora, the onchain GPU cloud.</div></div>
<div class="layer" id="s2"><div class="t-h2">Use the official address only.</div><div class="t-panel t-capanel" id="capanel"></div><div class="t-p" style="font-size:26px">Verify it on entertensora.com and @entertensora before you trade.</div></div>
""", setup='$("capanel").innerHTML = caHTML();', body="""
  if (env($("s1"), t, .1, 3.3)) { $("lv").style.opacity = .55 + .45 * Math.abs(Math.sin(t * 3)); }
  env($("s2"), t, 3.2, 7.5, { rise: 24 });
""")

V["t3-pay"] = dict(dur=12, seed=103, tide=".6", band=7, end=9.4, tag="Pay for compute with $TSRA", nfa=False, css="""
.t-chk{width:860px;padding:38px 44px}
.t-seg{display:flex;padding:6px;border-radius:16px;background:rgba(0,0,0,.4);border:1px solid rgba(140,255,215,.16);margin-top:18px}
.t-seg span{flex:1;text-align:center;padding:16px;border-radius:12px;font-size:28px;font-weight:600;color:#7fa69b}
.t-seg span.on{background:#00c99a;color:#00140f}
.t-line{display:flex;justify-content:space-between;font-size:30px;padding:18px 0;border-bottom:1px solid rgba(140,255,215,.12)}
.t-btn{margin-top:26px;text-align:center;padding:22px;border-radius:16px;background:#00c99a;color:#00140f;font-size:30px;font-weight:600}
""", html="""
<div class="layer" id="s1"><span class="t-badge t-plan"><i></i>Rolling out</span><div class="t-h" style="margin-top:28px">Pay for compute<br>with <span class="grad">$TSRA.</span></div></div>
<div class="layer" id="s2"><div class="t-panel t-chk">
  <div class="t-lbl">Top up credits · pay with</div>
  <div class="t-seg"><span id="p0">USDC</span><span id="p1">HYPE</span><span id="p2">$TSRA</span></div>
  <div class="t-line" style="margin-top:22px"><span class="muted">Use for</span><span>GPUs · AI models · agents</span></div>
  <div class="t-line"><span class="muted">Credits</span><span>One balance for everything</span></div>
  <div class="t-btn" id="btn">Pay with $TSRA</div>
</div><div class="t-p">One more way to top up, next to USDC and HYPE.</div></div>
""", setup="", body="""
  env($("s1"), t, .1, 3.4);
  if (env($("s2"), t, 3.3, 9.5, { rise: 30 })) {
    const sel = t < 4.6 ? 0 : t < 5.6 ? 1 : 2; [0, 1, 2].forEach(i => $("p" + i).classList.toggle("on", i === sel));
    $("btn").style.transform = `scale(${t > 7.2 && t < 7.45 ? .96 : 1})`; $("btn").textContent = t > 7.4 ? "Credits added ✓" : "Pay with $TSRA";
  }
""")

V["t4-burn"] = dict(dur=15, seed=104, tide=".55", band=7, end=12.4, tag="Spent $TSRA is burned", nfa=False, css="""
.t-flow{display:flex;align-items:center;gap:30px;margin-top:50px}
.t-node{width:300px;padding:34px 24px;text-align:center}
.t-node b{display:block;font-size:34px;font-weight:650;margin-top:16px}
.t-node span{font-size:22px;color:#93a8a2}
.t-node .t-ic{margin:0 auto}
.t-arrow{width:120px;height:4px;border-radius:4px;background:rgba(140,255,215,.15);position:relative;overflow:hidden}
.t-arrow i{position:absolute;top:0;height:100%;width:40%;background:linear-gradient(90deg,transparent,#00c99a,transparent)}
.t-fire .t-ic{background:rgba(255,107,107,.12);border-color:rgba(255,138,122,.5)}.t-fire .t-ic svg{stroke:#ff8a7a}
.t-clock{font-family:'Geist Mono',monospace;font-size:120px;font-weight:500;letter-spacing:-.02em;margin-top:20px}
""", html="""
<div class="layer" id="s1"><span class="t-badge t-plan"><i></i>Planned</span><div class="t-h" style="margin-top:28px">Every <span class="grad">$TSRA</span> spent<br>on compute is burned.</div></div>
<div class="layer" id="s2"><div class="t-flow">
  <div class="t-panel t-node"><div class="t-ic">""" + "${ICON.pay}" + """</div><b>Pay</b><span>Top up with $TSRA</span></div><div class="t-arrow"><i id="a0"></i></div>
  <div class="t-panel t-node"><div class="t-ic">""" + "${ICON.chip}" + """</div><b>Use</b><span>Credits spent on compute</span></div><div class="t-arrow"><i id="a1"></i></div>
  <div class="t-panel t-node t-fire"><div class="t-ic">""" + "${ICON.burn}" + """</div><b>Burn</b><span>Sent to the dead address</span></div>
</div></div>
<div class="layer" id="s3"><div class="t-lbl">Every UTC hour, at minute 15</div><div class="t-clock" id="clk">12:14:57</div><div class="t-p">The $TSRA behind used credits is burned, onchain, every hour.</div></div>
""", setup="""for (const el of document.querySelectorAll(".t-ic")) el.innerHTML = el.innerHTML.replace("${ICON.pay}", ICON.pay).replace("${ICON.chip}", ICON.chip).replace("${ICON.burn}", ICON.burn);""", body="""
  env($("s1"), t, .1, 3.6);
  if (env($("s2"), t, 3.5, 8.3, { rise: 30 })) { stagger($("s2").querySelectorAll(".t-node"), t, 3.7, .5, .5, 30); ["a0", "a1"].forEach((id, i) => $(id).style.left = (((t * .8 + i * .4) % 1) * 140 - 40) + "%"); }
  if (env($("s3"), t, 8.2, 12.5)) { const s = Math.min(3, Math.floor((t - 8.6) * 1.6)); $("clk").textContent = s < 3 ? `12:14:${57 + Math.max(0, s)}` : "12:15:00"; $("clk").style.color = s >= 3 ? "#ff8a7a" : ""; }
""")

V["t5-perks"] = dict(dur=18, seed=105, tide=".6", band=8, end=15.4, tag="Perks for $TSRA holders", nfa=False, css="""
.t-perks{display:flex;gap:26px;margin-top:46px}
.t-perk{width:470px;padding:40px 40px 44px}
.t-perk b{display:block;font-size:40px;font-weight:650;margin-top:24px;letter-spacing:-.02em}
.t-perk span{font-size:24px;color:#93a8a2;line-height:1.45;display:block;margin-top:10px}
.t-wal{width:760px;padding:34px 40px;display:flex;align-items:center;gap:26px;margin-top:40px}
.t-unl{margin-left:auto;font-family:'Geist Mono',monospace;font-size:22px;letter-spacing:.16em;color:#00c99a}
""", html="""
<div class="layer" id="s1"><span class="t-badge t-plan"><i></i>Planned</span><div class="t-h" style="margin-top:28px">Hold <span class="grad">$TSRA.</span><br>Unlock perks.</div></div>
<div class="layer" id="s2"><div class="t-h2">Holder perks on Tensora</div><div class="t-perks">
  <div class="t-panel t-perk"><div class="t-ic" id="i0"></div><b>Discounts</b><span>Lower prices on outputs and GPU time.</span></div>
  <div class="t-panel t-perk"><div class="t-ic" id="i1"></div><b>Free daily outputs</b><span>A daily allowance of images and clips in the Playground.</span></div>
</div><div class="t-panel t-wal"><div class="t-ic" id="i2"></div><div><div class="t-lbl">Your wallet</div><div style="font-size:32px;font-weight:600;margin-top:6px">Holds $TSRA</div></div><span class="t-unl" id="unl">CHECKING…</span></div></div>
<div class="layer" id="s3"><div class="t-h2">Rolling out with GPU rental<br>and AI models.</div><div class="t-p">Details are announced on entertensora.com.</div></div>
""", setup='$("i0").innerHTML = ICON.perk; $("i1").innerHTML = ICON.pay; $("i2").innerHTML = ICON.wallet;', body="""
  env($("s1"), t, .1, 3.6);
  if (env($("s2"), t, 3.5, 11.6, { rise: 30 })) { stagger($("s2").querySelectorAll(".t-perk,.t-wal"), t, 3.8, .6, .55, 34); $("unl").textContent = t > 7.6 ? "PERKS UNLOCKED ✓" : "CHECKING…"; }
  env($("s3"), t, 11.5, 15.5);
""")

V["t6-three-uses"] = dict(dur=20, seed=106, tide=".6", band=8, end=17.2, tag="Three uses. One token.", nfa=True, css="""
.t-uses{display:grid;grid-template-columns:repeat(3,1fr);gap:26px;width:1560px;margin-top:50px}
.t-use{padding:44px 40px 48px;min-height:430px}
.t-use b{display:block;font-size:46px;font-weight:650;margin-top:26px;letter-spacing:-.02em}
.t-use span{font-size:25px;color:#93a8a2;line-height:1.45;display:block;margin-top:12px}
.t-use .t-badge{margin-top:26px;font-size:18px}
""", html="""
<div class="layer" id="s1"><div class="t-h">Three uses.<br><span class="grad">One token.</span></div></div>
<div class="layer" id="s2"><div class="t-uses">
  <div class="t-panel t-use"><div class="t-num">01</div><b>Pay</b><span>Top up credits with $TSRA, next to USDC and HYPE.</span><span class="t-badge t-plan"><i></i>Rolling out</span></div>
  <div class="t-panel t-use"><div class="t-num">02</div><b>Burn</b><span>$TSRA spent on compute is burned every hour.</span><span class="t-badge t-plan"><i></i>Planned</span></div>
  <div class="t-panel t-use"><div class="t-num">03</div><b>Perks</b><span>Holders get discounts and free daily outputs.</span><span class="t-badge t-plan"><i></i>Planned</span></div>
</div></div>
<div class="layer" id="s3"><div class="t-h2">Built into the product,<br>not bolted on.</div><div class="t-p">Each use ships with the Tensora feature it powers.</div></div>
""", setup="", body="""
  env($("s1"), t, .1, 3.4);
  if (env($("s2"), t, 3.3, 13.4, { rise: 24 })) stagger($("s2").querySelectorAll(".t-use"), t, 3.6, 1.6, .6, 40);
  env($("s3"), t, 13.3, 17.3);
""")

V["t7-anti-scam"] = dict(dur=24, seed=107, tide=".5", band=9, end=21.2, tag="Stay safe", nfa=False, css="""
.t-dm{width:860px;padding:30px 34px;position:relative;margin-top:40px}
.t-bub{background:#0c1f1b;border-radius:22px 22px 22px 6px;padding:22px 26px;font-size:28px;line-height:1.4;margin-top:16px;color:#cfe6df}
.t-cross{position:absolute;inset:0;border-radius:28px;border:3px solid #ff6b6b;background:rgba(255,80,80,.08);opacity:0;display:flex;align-items:center;justify-content:center}
.t-cross span{font-family:'Geist Mono',monospace;font-size:46px;font-weight:700;letter-spacing:.2em;color:#ff8a7a;background:#160807;padding:10px 26px;border-radius:12px;transform:rotate(-8deg)}
.t-rules{display:flex;flex-direction:column;gap:18px;width:1220px;margin-top:40px}
.t-rule{display:flex;align-items:center;gap:26px;padding:24px 32px}
.t-rule b{font-size:36px;font-weight:600;letter-spacing:-.01em}
.t-capanel{width:1320px;padding:40px 48px;margin-top:40px}
""", html="""
<div class="layer" id="s1"><span class="t-badge t-warn"><i></i>Safety</span><div class="t-h" style="margin-top:28px">Scammers love<br>new tokens.</div></div>
<div class="layer" id="s2"><div class="t-lbl">This is a scam</div><div class="t-panel t-dm"><div class="t-lbl">New message · @tensora_support_help</div>
  <div class="t-bub">Hi! Your $TSRA airdrop is ready 🎁 Connect here and send your seed phrase to claim.</div>
  <div class="t-cross" id="cross"><span>SCAM</span></div></div></div>
<div class="layer" id="s3"><div class="t-rules">
  <div class="t-panel t-rule"><div class="t-ic" id="r0"></div><b>We never DM you first.</b></div>
  <div class="t-panel t-rule"><div class="t-ic" id="r1"></div><b>We never ask for your seed phrase.</b></div>
  <div class="t-panel t-rule"><div class="t-ic" id="r2"></div><b>The address is only on entertensora.com and @entertensora.</b></div>
</div></div>
<div class="layer" id="s4"><div class="t-h2">Check the address. Every time.</div><div class="t-panel t-capanel" id="capanel"></div></div>
""", setup='$("capanel").innerHTML = caHTML(); $("r0").innerHTML = ICON.shield; $("r1").innerHTML = ICON.shield; $("r2").innerHTML = ICON.shield;', body="""
  env($("s1"), t, .1, 3.4);
  if (env($("s2"), t, 3.3, 8.6, { rise: 24 })) { const k = eo(seg(t, 5.6, 6.1)); $("cross").style.opacity = k; $("cross").firstChild.style.transform = `rotate(-8deg) scale(${1.4 - .4 * k})`; }
  if (env($("s3"), t, 8.5, 15.6)) stagger($("s3").querySelectorAll(".t-rule"), t, 8.8, .9, .5, 30);
  env($("s4"), t, 15.5, 21.3, { rise: 20 });
""")

V["t8-explainer"] = dict(dur=28, seed=108, tide=".6", band=9, end=25.2, tag="What is $TSRA?", nfa=True, css="""
.t-two{display:flex;gap:30px;margin-top:44px;width:1500px}
.t-col{flex:1;padding:40px 44px}
.t-li{display:flex;align-items:center;gap:16px;font-size:30px;padding:14px 0;border-bottom:1px solid rgba(140,255,215,.1)}
.t-li:last-child{border:0}
.t-dot{width:14px;height:14px;border-radius:50%;flex:none}
.t-capanel{width:1320px;padding:40px 48px;margin-top:36px}
""", html="""
<div class="layer" id="s1"><div class="t-lbl">Explainer</div><div class="t-h" style="margin-top:24px">What is <span class="grad">$TSRA?</span></div></div>
<div class="layer" id="s2"><div class="t-h2">Tensora is the onchain GPU cloud.</div><div class="t-p">Your wallet is your account. Rent GPUs by the second, make AI outputs per use,<br>and let agents pay per request.</div></div>
<div class="layer" id="s3"><div class="t-two">
  <div class="t-panel t-col"><span class="t-badge t-live"><i></i>Live today</span><div style="margin-top:20px">
    <div class="t-li"><span class="t-dot" style="background:#00c99a"></span>Wallet sign-in</div>
    <div class="t-li"><span class="t-dot" style="background:#00c99a"></span>Top up with USDC or HYPE</div>
    <div class="t-li"><span class="t-dot" style="background:#00c99a"></span>Hourly receipts you can verify</div></div></div>
  <div class="t-panel t-col"><span class="t-badge t-plan"><i></i>$TSRA · rolling out</span><div style="margin-top:20px">
    <div class="t-li"><span class="t-dot" style="background:#ffcf4a"></span>Pay for compute with $TSRA</div>
    <div class="t-li"><span class="t-dot" style="background:#ffcf4a"></span>Spent $TSRA burned every hour</div>
    <div class="t-li"><span class="t-dot" style="background:#ffcf4a"></span>Holder discounts and free outputs</div></div></div>
</div></div>
<div class="layer" id="s4"><div class="t-h2">One official address.</div><div class="t-panel t-capanel" id="capanel"></div></div>
""", setup='$("capanel").innerHTML = caHTML();', body="""
  env($("s1"), t, .1, 3.6);
  env($("s2"), t, 3.5, 8.6);
  if (env($("s3"), t, 8.5, 19.0, { rise: 24 })) stagger($("s3").querySelectorAll(".t-li"), t, 9.0, .5, .4, 16);
  env($("s4"), t, 18.9, 25.3, { rise: 20 });
""")

V["t9-roadmap"] = dict(dur=32, seed=109, tide=".6", band=10, end=29.2, tag="Where $TSRA is going", nfa=False, css="""
.t-tl{position:relative;width:1560px;margin-top:60px;display:grid;grid-template-columns:repeat(4,1fr);gap:22px}
.t-rail{position:absolute;left:0;right:0;top:15px;height:4px;border-radius:4px;background:rgba(140,255,215,.12)}
.t-rail i{display:block;height:100%;width:0;border-radius:4px;background:linear-gradient(90deg,#00c99a,#2fd4ff,#a6f04a)}
.t-st{position:relative;padding-top:56px}
.t-st::before{content:"";position:absolute;top:4px;left:0;width:26px;height:26px;border-radius:50%;background:#020b09;border:4px solid rgba(140,255,215,.3)}
.t-st.on::before{border-color:#00c99a;background:#00c99a}
.t-stc{padding:30px 32px;min-height:330px}
.t-stc b{display:block;font-size:36px;font-weight:650;margin:18px 0 14px}
.t-stc div{font-size:23px;color:#a9c2bb;line-height:1.6}
.t-capanel{width:1320px;padding:40px 48px;margin-top:36px}
""", html="""
<div class="layer" id="s1"><div class="t-lbl">Roadmap</div><div class="t-h" style="margin-top:24px">Where <span class="grad">$TSRA</span> is going.</div></div>
<div class="layer" id="s2"><div class="t-tl"><div class="t-rail"><i id="rail"></i></div>
  <div class="t-st" id="q0"><div class="t-panel t-stc"><span class="t-badge t-live"><i></i>Live</span><b>Tensora</b><div>Wallet sign-in<br>USDC & HYPE top up<br>Hourly receipts</div></div></div>
  <div class="t-st" id="q1"><div class="t-panel t-stc"><span class="t-badge t-live"><i></i>Live</span><b>$TSRA</b><div>Contract published<br>on Elysium</div></div></div>
  <div class="t-st" id="q2"><div class="t-panel t-stc"><span class="t-badge t-plan"><i></i>Rolling out</span><b>Utility</b><div>Pay with $TSRA<br>Hourly burn<br>Holder perks</div></div></div>
  <div class="t-st" id="q3"><div class="t-panel t-stc"><span class="t-badge t-plan"><i></i>Next</span><b>Compute</b><div>GPU rental<br>AI models<br>Agents with x402</div></div></div>
</div></div>
<div class="layer" id="s3"><div class="t-h2">The official $TSRA contract</div><div class="t-panel t-capanel" id="capanel"></div></div>
""", setup='$("capanel").innerHTML = caHTML();', body="""
  env($("s1"), t, .1, 3.6);
  if (env($("s2"), t, 3.5, 21.0, { rise: 24 })) {
    const steps = [4.2, 7.8, 11.4, 15.0];
    steps.forEach((a, i) => { const el = $("q" + i), k = eo(seg(t, a, a + .6)); el.style.opacity = k; el.style.transform = `translateY(${(1 - k) * 30}px)`; el.classList.toggle("on", t > a + .4 && i < 2); });
    $("rail").style.width = (eio(seg(t, 4.2, 15.6)) * 100) + "%";
  }
  env($("s3"), t, 20.9, 29.3, { rise: 20 });
""")

V["t10-story"] = dict(dur=40, seed=110, tide=".35 + .5 * seg(t, 0, 30)", band=10, end=36.4, tag="The token of Tensora", nfa=True, css="""
.t-capanel{width:1320px;padding:40px 48px;margin-top:36px}
.t-three{display:flex;gap:22px;margin-top:44px}
.t-three div{font-size:44px;font-weight:650;padding:26px 40px}
""", html="""
<div class="layer" id="s1"><div class="t-h">Compute should work<br>like a <span class="grad">wallet.</span></div></div>
<div class="layer" id="s2"><div class="t-h2">So we built Tensora.</div><div class="t-p">The onchain GPU cloud. Sign in with a wallet, top up with USDC or HYPE,<br>and every deposit is verified onchain.</div></div>
<div class="layer" id="s3"><div class="t-h2">Every network needs a token<br>that <span class="grad">does real work.</span></div></div>
<div class="layer" id="s4"><div id="c1slot"></div><div class="t-ticker grad" style="margin-top:34px;font-size:150px">$TSRA</div></div>
<div class="layer" id="s5"><div class="t-three"><div class="t-panel">Pay</div><div class="t-panel">Burn</div><div class="t-panel">Perks</div></div><div class="t-p">Rolling out with GPU rental and AI models.</div></div>
<div class="layer" id="s6"><div class="t-h2">Only trust the official address.</div><div class="t-panel t-capanel" id="capanel"></div><div class="t-p" style="font-size:24px">We never DM first. We never ask for your seed phrase.</div></div>
""", setup='$("c1slot").outerHTML = coinHTML("c1"); $("capanel").innerHTML = caHTML();', body="""
  env($("s1"), t, .2, 5.0);
  env($("s2"), t, 4.9, 11.0);
  env($("s3"), t, 10.9, 15.4);
  if (env($("s4"), t, 15.3, 20.6, { rise: 0, scale: .9 })) spinCoin($("c1"), t, 15.3, 2);
  if (env($("s5"), t, 20.5, 26.6)) stagger($("s5").querySelectorAll(".t-three div"), t, 20.8, .45, .5, 30);
  env($("s6"), t, 26.5, 36.5, { rise: 20 });
""")

for name, d in V.items():
    nfa = '<div class="t-nfa" id="nfa">Not financial advice · Crypto is risky</div>' if d["nfa"] else ""
    nfacall = f"\n  nfa(t, {d['end']}, {d['dur']});" if d["nfa"] else ""
    page = HEAD.format(css=d["css"]) + d["html"] + TAIL.format(nfa=nfa, dur=d["dur"], seed=d["seed"], tag=d["tag"], setup=d["setup"],
        tide=d["tide"], band=d["band"], body=d["body"].rstrip(), end=d["end"], nfacall=nfacall)
    open(os.path.join(HERE, name + ".html"), "w").write(page)
print("wrote", len(V))
