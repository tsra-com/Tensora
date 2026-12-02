#!/usr/bin/env python3
"""Render the 10 $TSRA social images (1920x1080, PNG + JPG).

The contract address and network come from brand/tsra-token.json:
  {"ca": "0x...", "network": "Elysium"}
While ca is "__CA__" the images show "CA announced soon" instead of an address.

Usage:  python3 brand/images/src/tsra/render.py
Output: brand/images/out/tsra/NN-name.png and .jpg
"""
import html, json, os, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
BRAND = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT = os.path.join(BRAND, "images", "out", "tsra")
os.makedirs(OUT, exist_ok=True)

tok = json.load(open(os.path.join(BRAND, "tsra-token.json")))
CA, NET = tok.get("ca", "__CA__"), tok.get("network", "__NETWORK__")
HAS_CA = bool(CA) and CA != "__CA__"
HAS_NET = bool(NET) and NET != "__NETWORK__"
NETWORK = ("Elysium · Hyperliquid L2" if NET.strip().lower() == "elysium" else html.escape(NET)) if HAS_NET else "Network announced with the CA"
DISCLAIMER = "Not financial advice. $TSRA is a utility token; no promise of value."

def ca_html(cls="ca"):
    if HAS_CA:
        a = html.escape(CA)
        # split long addresses into two lines at the middle for large layouts
        return f'<div class="{cls} mono">{a}</div>'
    return f'<div class="{cls} pending mono">CA ANNOUNCED SOON</div>'

HEAD = '''<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../../../video/social/kit.css"><link rel="stylesheet" href="../common.css">
<style>
.mono{font-family:'Geist Mono',monospace}
.disc{position:absolute;left:120px;right:120px;bottom:18px;z-index:5;text-align:center;font-size:17px;color:#8fa9a2;letter-spacing:.02em}
.brandbar{bottom:58px}
.ca{font-size:30px;letter-spacing:.02em;color:#eef8f4;word-break:break-all}
.pending{color:#ffcf4a!important;letter-spacing:.2em!important}
.tk{font-size:220px;font-weight:800;letter-spacing:-.06em;line-height:.9}
.red{color:#ff7a6b}
.pill2{display:inline-flex;align-items:center;gap:10px;font-family:'Geist Mono',monospace;font-size:20px;letter-spacing:.16em;padding:8px 16px;border-radius:999px;text-transform:uppercase;white-space:nowrap;border:1px solid rgba(255,122,107,.5);background:rgba(255,122,107,.1);color:#ff9a8d}
.pill2 i{width:10px;height:10px;border-radius:50%;background:currentColor}
@@CSS@@
</style></head><body>
<div class="page">@@BODY@@</div>
<div class="brandbar"><div class="lg"><span id="cb"></span>TENSORA</div><div class="site">ENTERTENSORA.COM</div></div>
@@DISC@@
<div id="vig"></div><div id="grain"></div>
<script src="../../../video/social/kit.js"></script>
<script>setupBg(@@SEED@@); drawBg(@@T@@,{tide:.72}); document.getElementById("cb").outerHTML=CUBE; window.READY=1;</script>
</body></html>'''

def cube_svg(size):
    return f'<div style="width:{size}px;height:{size}px;filter:drop-shadow(0 30px 80px rgba(0,201,154,.55))" class="bigcube"></div>'

PAGES = []
def page(name, css, body, seed=5, t="2.6", disclaimer=True):
    PAGES.append((name, css, body, seed, t, disclaimer))

SOON = '<span class="soon"><i></i>%s</span>'
LIVE = '<span class="live"><i></i>%s</span>'

# 01 intro
page("01-tsra-intro", """
.g{display:grid;grid-template-columns:1.35fr .65fr;gap:40px;align-items:center;flex:1}
.meta{display:flex;flex-direction:column;gap:16px;margin-top:44px;max-width:1080px}
.row{display:flex;align-items:center;gap:20px;padding:20px 26px}
.row .k{font-family:'Geist Mono',monospace;font-size:18px;letter-spacing:.2em;color:#7fd9bd;width:150px;flex:none}
.row .v{font-size:30px;font-weight:500;min-width:0;white-space:nowrap}
.row .ca{font-size:27px;letter-spacing:0}
""", f"""<div class="g"><div>
<div class="kick">The token of Tensora</div>
<div class="tk grad" style="margin-top:22px">$TSRA</div>
<div class="lead" style="font-size:38px;color:#eaf6f2;font-weight:500;margin-top:30px">The token of the onchain GPU cloud.</div>
<div class="meta">
  <div class="box row"><span class="k">NETWORK</span><span class="v">{NETWORK}</span></div>
  <div class="box row"><span class="k">CONTRACT</span>{ca_html('ca v')}</div>
</div></div>
<div style="display:flex;justify-content:center">{cube_svg(440)}</div></div>""", seed=101)

# 02 official CA
page("02-official-ca", """
.wrapc{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.cabox{margin-top:40px;padding:44px 56px;max-width:1500px}
.cabox .ca{font-size:46px;line-height:1.35}
.cabox .pending{font-size:56px}
.checks{display:grid;grid-template-columns:repeat(3,1fr);gap:16px;margin-top:34px;max-width:1500px;width:100%}
.ck{display:flex;gap:14px;align-items:flex-start;padding:20px 22px;text-align:left;font-size:22px;line-height:1.35;color:#cfe3dc}
.ck b{width:30px;height:30px;border-radius:50%;background:#00c99a;flex:none;position:relative;margin-top:2px}
.ck b::after{content:"";position:absolute;left:10px;top:5px;width:7px;height:14px;border:solid #00140f;border-width:0 3px 3px 0;transform:rotate(45deg)}
""", f"""<div class="wrapc">
<div class="kick">Official contract address</div>
<div class="title" style="font-size:96px">The only <span class="grad">$TSRA.</span></div>
<div class="box cabox"><div class="mono" style="font-size:20px;letter-spacing:.2em;color:#7fd9bd;margin-bottom:18px">{NETWORK.upper()}</div>{ca_html()}</div>
<div class="checks">
<div class="box ck"><b></b>Match it with entertensora.com and @entertensora on X.</div>
<div class="box ck"><b></b>Check the address character by character, not just the first and last few.</div>
<div class="box ck"><b></b>Any other address is not $TSRA.</div>
</div></div>""", seed=102)

# 03 three uses
page("03-three-uses", """
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:64px;align-items:stretch}
.c{min-height:400px}
.c{padding:40px 38px;display:flex;flex-direction:column;gap:18px}
.c .n{font-family:'Geist Mono',monospace;font-size:20px;letter-spacing:.2em;color:#7fd9bd}
.c h3{font-size:46px;font-weight:650;letter-spacing:-.03em;line-height:1.05}
.c p{font-size:24px;color:#a9bfb8;line-height:1.45}
.c .soon{margin-top:auto;align-self:flex-start}
""", f"""<div class="kick">What $TSRA is for</div>
<div class="title">Three uses. <span class="grad">One token.</span></div>
<div class="cards">
<div class="box c"><span class="n">01 · PAY</span><h3>Pay for compute</h3><p>Top up credits with $TSRA, then spend them on GPUs and AI models.</p>{SOON % 'Rolling out'}</div>
<div class="box c"><span class="n">02 · BURN</span><h3>Burned on use</h3><p>$TSRA paid for credits is burned as those credits are used.</p>{SOON % 'Planned'}</div>
<div class="box c"><span class="n">03 · PERKS</span><h3>Holder perks</h3><p>Discounts and free daily outputs in the Playground for holders.</p>{SOON % 'Planned'}</div>
</div>""", seed=103)

# 04 pay with TSRA flow
page("04-pay-with-tsra", """
.flow{display:flex;align-items:center;gap:18px;margin-top:80px}
.st{flex:1;padding:36px 28px;text-align:center;min-height:250px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px}
.st .ic{width:84px;height:84px;border-radius:24px;background:rgba(0,201,154,.12);border:1px solid rgba(0,201,154,.4);display:flex;align-items:center;justify-content:center;font-family:'Geist Mono',monospace;font-size:26px;font-weight:600;color:#00c99a}
.st b{font-size:32px;font-weight:650}
.st span{font-size:20px;color:#93a8a2}
.ar{font-size:44px;color:#00c99a;flex:none}
""", f"""<div style="display:flex;justify-content:space-between;align-items:flex-start"><div>
<div class="kick">Pay with $TSRA</div>
<div class="title">From token <span class="grad">to compute.</span></div></div>{SOON % 'Rolling out'}</div>
<div class="flow">
<div class="box st"><div class="ic"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#00c99a" stroke-width="1.8"><path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15v13H5a2 2 0 0 1-2-2V5"/><path d="M16 13h.01"/></svg></div><b>Your wallet</b><span>Signed in with one signature</span></div>
<div class="ar">→</div>
<div class="box st"><div class="ic">$T</div><b>$TSRA</b><span>Sent to top up</span></div>
<div class="ar">→</div>
<div class="box st"><div class="ic">CR</div><b>Credits</b><span>One balance for everything</span></div>
<div class="ar">→</div>
<div class="box st"><div class="ic"><svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#00c99a" stroke-width="1.8"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="9" cy="12" r="3"/><path d="M15 9h4M15 12h4M15 15h4"/></svg></div><b>GPUs &amp; models</b><span>Billed per second or per output</span></div>
</div>
<div class="lead" style="margin-top:40px">USDC and HYPE top ups are live today. Paying with $TSRA is the next payment option.</div>""", seed=104)

# 05 burn
page("05-burn", """
.g{display:grid;grid-template-columns:1fr 1fr;gap:70px;align-items:center;flex:1}
.pipe{display:flex;flex-direction:column;gap:16px}
.p{display:flex;align-items:center;gap:22px;padding:26px 30px}
.p .t{font-family:'Geist Mono',monospace;font-size:20px;letter-spacing:.14em;color:#7fd9bd;width:110px;flex:none}
.p b{font-size:30px;font-weight:600}
.p span{display:block;font-size:20px;color:#93a8a2;margin-top:4px}
.dead{font-family:'Geist Mono',monospace;font-size:22px;color:#ff9a8d}
.flame{width:120px;height:120px;border-radius:50%;margin:0 auto 26px;background:radial-gradient(circle at 50% 60%,rgba(255,207,74,.95),rgba(255,122,107,.6) 45%,rgba(255,122,107,0) 70%);filter:blur(1px)}
""", f"""<div class="g"><div>
<div style="display:flex;gap:14px;align-items:center"><div class="kick">Burn</div>{SOON % 'Planned'}</div>
<div class="title">Used credits,<br><span class="grad">burned $TSRA.</span></div>
<div class="lead">When credits bought with $TSRA are used, the $TSRA behind them is sent to the dead address. Once an hour, in public, with a transaction anyone can check.</div>
</div>
<div class="pipe">
<div class="box p"><span class="t">01</span><div><b>Top up with $TSRA</b><span>Credits land in your balance</span></div></div>
<div class="box p"><span class="t">02</span><div><b>Use the credits</b><span>GPUs and models</span></div></div>
<div class="box p"><span class="t">03</span><div><b>Hourly burn</b><span class="dead">→ 0x000…dEaD</span></div></div>
</div></div>""", seed=105)

# 06 holder perks
page("06-holder-perks", """
.cards{display:grid;grid-template-columns:1fr 1fr;gap:26px;margin-top:60px}
.c{padding:44px;display:flex;gap:28px;align-items:flex-start}
.c .ic{width:92px;height:92px;border-radius:26px;flex:none;display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:700}
.c h3{font-size:44px;font-weight:650;letter-spacing:-.03em}
.c p{font-size:24px;color:#a9bfb8;line-height:1.45;margin-top:12px}
""", f"""<div style="display:flex;justify-content:space-between;align-items:flex-start"><div>
<div class="kick">Holder perks</div>
<div class="title">Hold $TSRA.<br><span class="grad">Make more for less.</span></div></div>{SOON % 'Planned'}</div>
<div class="cards">
<div class="box c"><div class="ic" style="background:rgba(0,201,154,.12);color:#00c99a;border:1px solid rgba(0,201,154,.4)">%</div><div><h3>Discounts</h3><p>Lower prices on GPUs and model outputs for wallets that hold $TSRA.</p></div></div>
<div class="box c"><div class="ic" style="background:rgba(47,212,255,.12);color:#2fd4ff;border:1px solid rgba(47,212,255,.4)">✦</div><div><h3>Free daily outputs</h3><p>A daily allowance of free images and clips in the Playground.</p></div></div>
</div>
<div class="lead" style="margin-top:34px;font-size:24px">Thresholds and amounts will be published on entertensora.com before perks go live.</div>""", seed=106)

# 07 anti scam
page("07-anti-scam", """
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:56px}
.c{padding:38px 34px;border-color:rgba(255,122,107,.3)!important}
.c .x{width:56px;height:56px;border-radius:50%;background:rgba(255,122,107,.14);border:1px solid rgba(255,122,107,.5);display:flex;align-items:center;justify-content:center;color:#ff9a8d;font-size:30px;font-weight:700;margin-bottom:22px}
.c h3{font-size:38px;font-weight:650;letter-spacing:-.02em}
.c p{font-size:22px;color:#b8c8c3;line-height:1.45;margin-top:12px}
.ok{margin-top:36px;padding:26px 34px;display:flex;align-items:center;gap:20px;font-size:26px}
.ok b{color:#00c99a}
""", f"""<span class="pill2" style="align-self:flex-start"><i></i>Stay safe</span>
<div class="title" style="margin-top:22px">Fakes will <span style="color:#ffcf4a">copy the name.</span></div>
<div class="cards">
<div class="box c"><div class="x">×</div><h3>Fake tokens</h3><p>Anyone can deploy a token called TSRA. Only one contract address is real.</p></div>
<div class="box c"><div class="x">×</div><h3>Impersonators</h3><p>Look-alike accounts and sites. Check the handle and the domain carefully.</p></div>
<div class="box c"><div class="x">×</div><h3>DMs</h3><p>We never DM first, and no one from Tensora will ever ask for your seed phrase.</p></div>
</div>
<div class="box ok">Official sources only: <b>entertensora.com</b> and <b>@entertensora</b> on X.</div>""", seed=107)

# 08 where TSRA fits
page("08-where-tsra-fits", """
.d{position:relative;flex:1;margin-top:40px}
.n{position:absolute;padding:24px 28px;width:400px}
.n b{font-size:28px;font-weight:600;display:block}
.n .d{font-size:19px;color:#93a8a2;display:block;margin-top:6px;line-height:1.4}
.n .live,.n .soon{display:inline-flex}
.n .live,.n .soon{margin-top:14px;font-size:16px}
.hub{border-color:rgba(0,201,154,.5)!important;box-shadow:0 0 0 6px rgba(0,201,154,.08),0 40px 120px -40px #000}
.tsra{border-color:rgba(166,240,74,.55)!important;box-shadow:0 0 0 6px rgba(166,240,74,.08),0 40px 120px -40px #000}
svg.lines{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
""", f"""<div class="kick">Where $TSRA fits</div>
<div class="title" style="font-size:72px">One token inside <span class="grad">the Tensora stack.</span></div>
<div class="d">
<svg class="lines" viewBox="0 0 1680 560" preserveAspectRatio="none">
<g fill="none" stroke="rgba(0,201,154,.55)" stroke-width="2.5" stroke-dasharray="8 8">
<path d="M400 90 L640 230"/><path d="M400 400 L640 300"/><path d="M1040 260 L1280 90"/><path d="M1040 290 L1280 420"/>
</g></svg>
<div class="box n" style="left:0;top:10px"><b>Your wallet</b><span class="d">Sign in with one signature</span>{LIVE % 'Live'}</div>
<div class="box n tsra" style="left:0;top:330px"><b class="grad">$TSRA</b><span class="d">Pay for credits · burned on use · holder perks</span>{SOON % 'Rolling out'}</div>
<div class="box n hub" style="left:640px;top:170px"><b>Tensora credits</b><span class="d">One balance, hourly receipts. Top up with USDC or HYPE today.</span>{LIVE % 'Live'}</div>
<div class="box n" style="left:1280px;top:10px"><b>GPU rental</b><span class="d">Whole GPUs, billed by the second</span>{SOON % 'Soon'}</div>
<div class="box n" style="left:1280px;top:340px"><b>AI models</b><span class="d">Image, video, voice, 3D per output</span>{SOON % 'Soon'}</div>
</div>""", seed=108)

# 09 token roadmap
ca_line = "CA published on entertensora.com" if HAS_CA else "CA published on entertensora.com"
page("09-token-roadmap", """
.cols{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;margin-top:56px}
.col{padding:38px 36px}
.col .h{display:flex;justify-content:space-between;align-items:center;margin-bottom:26px}
.col .h b{font-size:44px;font-weight:650;letter-spacing:-.03em}
.li{display:flex;gap:14px;align-items:flex-start;font-size:26px;padding:14px 0;border-top:1px solid rgba(140,255,215,.12);line-height:1.35}
.li i{width:12px;height:12px;border-radius:50%;flex:none;margin-top:12px}
""", f"""<div class="kick">$TSRA roadmap</div>
<div class="title">Shipped <span class="grad">in order.</span></div>
<div class="cols">
<div class="box col"><div class="h"><b>Now</b>{LIVE % 'Now'}</div><div class="li"><i style="background:#00c99a"></i>$TSRA launched</div><div class="li"><i style="background:#00c99a"></i>{ca_line}</div><div class="li"><i style="background:#00c99a"></i>USDC &amp; HYPE top up live on Tensora</div></div>
<div class="box col"><div class="h"><b>Next</b>{SOON % 'Next'}</div><div class="li"><i style="background:#ffcf4a"></i>Pay for credits with $TSRA</div><div class="li"><i style="background:#ffcf4a"></i>Hourly burns of used $TSRA</div></div>
<div class="box col"><div class="h"><b>Then</b>{SOON % 'Planned'}</div><div class="li"><i style="background:#2fd4ff"></i>Holder discounts</div><div class="li"><i style="background:#2fd4ff"></i>Free daily outputs in the Playground</div></div>
</div>""", seed=109)

# 10 safety rules
page("10-safety-rules", """
.rules{display:flex;flex-direction:column;gap:18px;margin-top:50px;max-width:1300px}
.r{display:flex;align-items:center;gap:30px;padding:30px 38px}
.r .num{font-family:'Geist Mono',monospace;font-size:28px;color:#ffcf4a;width:60px;flex:none}
.r b{font-size:40px;font-weight:650;letter-spacing:-.02em}
.r span{display:block;font-size:22px;color:#a9bfb8;margin-top:6px}
""", f"""<div class="kick">Three rules</div>
<div class="title">Keep your $TSRA <span class="grad">safe.</span></div>
<div class="rules">
<div class="box r"><span class="num">01</span><div><b>We never DM first.</b><span>Any message offering help, airdrops or support is not us.</span></div></div>
<div class="box r"><span class="num">02</span><div><b>Never share your seed phrase.</b><span>No one from Tensora will ever ask for it. Not support, not admins.</span></div></div>
<div class="box r"><span class="num">03</span><div><b>One official contract address.</b><span>Only on entertensora.com and @entertensora. Check it character by character.</span></div></div>
</div>""", seed=110)

# ---------- write + render ----------
for name, css, body, seed, t, disc in PAGES:
    d = f'<div class="disc">{DISCLAIMER}</div>' if disc else ""
    doc = HEAD.replace('@@CSS@@', css).replace('@@BODY@@', body).replace('@@DISC@@', d).replace('@@SEED@@', str(seed)).replace('@@T@@', str(t))
    # fill big cubes after kit loads
    doc = doc.replace('window.READY=1;', 'document.querySelectorAll(".bigcube").forEach(e=>e.innerHTML=CUBE.replace(/id="ts/g,\'id="b_ts\').replace(/url\\(#ts/g,"url(#b_ts"));window.READY=1;')
    open(os.path.join(HERE, name + ".html"), "w").write(doc)

js = os.path.join(HERE, "_shot.cjs")
open(js, "w").write("""
const {chromium}=require('/opt/node-tools/node_modules/playwright');
const [,,dir,out,...names]=process.argv;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
for(const n of names){await p.goto('file://'+dir+'/'+n+'.html?w=1920&h=1080');await p.waitForFunction(()=>window.READY===1);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:out+'/'+n+'.png'});}
await b.close();})();""")
names = [p[0] for p in PAGES]
subprocess.run(["node", js, HERE, OUT] + names, check=True)
from PIL import Image
for n in names:
    Image.open(os.path.join(OUT, n + ".png")).convert("RGB").save(os.path.join(OUT, n + ".jpg"), quality=85, optimize=True)
print("rendered", len(names), "CA set" if HAS_CA else "CA placeholder", "network set" if HAS_NET else "network placeholder")
