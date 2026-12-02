#!/usr/bin/env python3
"""Render the 6 batch-3 Tensora social images (1920x1080, PNG + JPG).
Usage: python3 brand/images/src/b3/render.py
Output: brand/images/out/b3/NN-name.png and .jpg"""
import json, os, subprocess

HERE = os.path.dirname(os.path.abspath(__file__))
BRAND = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
OUT = os.path.join(BRAND, "images", "out", "b3")
os.makedirs(OUT, exist_ok=True)
CA = json.load(open(os.path.join(BRAND, "tsra-token.json")))["ca"]
NFA = "Not financial advice. $TSRA is a utility token; no promise of value."

HEAD = '''<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../../../video/social/kit.css"><link rel="stylesheet" href="../common.css">
<style>
.mono{font-family:'Geist Mono',monospace}
.disc{position:absolute;left:120px;right:120px;bottom:18px;z-index:5;text-align:center;font-size:17px;color:#8fa9a2;letter-spacing:.02em}
.ex{display:inline-flex;font-family:'Geist Mono',monospace;font-size:18px;letter-spacing:.2em;padding:6px 14px;border-radius:999px;border:1px solid rgba(255,207,74,.45);color:#ffcf4a;background:rgba(255,207,74,.08)}
@@CSS@@
</style></head><body>
<div class="page">@@BODY@@</div>
<div class="brandbar" style="@@BB@@"><div class="lg"><span id="cb"></span>TENSORA</div><div class="site">ENTERTENSORA.COM</div></div>
@@DISC@@
<div id="vig"></div><div id="grain"></div>
<script src="../../../video/social/kit.js"></script>
<script>setupBg(@@SEED@@); drawBg(@@T@@,{tide:.72}); document.getElementById("cb").outerHTML=CUBE; window.READY=1;</script>
</body></html>'''

PAGES = []
def page(name, css, body, seed=5, t="2.6", disclaimer=False):
    PAGES.append((name, css, body, seed, t, disclaimer))

LIVE = '<span class="live"><i></i>%s</span>'
SOON = '<span class="soon"><i></i>%s</span>'

# 01 GPU by the second (illustrative example)
page("01-gpu-second", """
.cmp{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin-top:54px}
.c{padding:36px 40px}
.c .k{font-family:'Geist Mono',monospace;font-size:20px;letter-spacing:.2em;color:#7fa69b}
.c .big{font-size:96px;font-weight:700;letter-spacing:-.04em;margin-top:14px;font-variant-numeric:tabular-nums}
.c .big small{font-size:36px;color:#93a8a2;font-weight:500}
.bar{height:22px;border-radius:12px;background:rgba(255,255,255,.07);margin-top:26px;overflow:hidden;display:flex}
.bar i{display:block;height:100%}
.used{background:linear-gradient(90deg,#00c99a,#2fd4ff)}
.idle{background:repeating-linear-gradient(135deg,rgba(255,122,107,.55) 0 10px,rgba(255,122,107,.25) 10px 20px)}
.c p{font-size:26px;color:#a9bfb8;margin-top:20px;line-height:1.4}
.c.t{border-color:rgba(0,201,154,.45)}
.top{display:flex;align-items:center;gap:18px;flex-wrap:wrap}
""", f"""
<div class="top"><div class="kick">GPU rental</div>{SOON % 'Launching soon'}<span class="ex">EXAMPLE</span></div>
<div class="title">A 7-minute job should cost <span class="grad">7 minutes.</span></div>
<div class="cmp">
  <div class="box c"><div class="k">BILLED BY THE HOUR</div><div class="big">60 <small>min billed</small></div>
    <div class="bar"><i class="used" style="width:11.7%"></i><i class="idle" style="width:88.3%"></i></div>
    <p>7 minutes of work, 53 minutes of paid waiting.</p></div>
  <div class="box c t"><div class="k">TENSORA · BY THE SECOND</div><div class="big grad">7 <small>min billed</small></div>
    <div class="bar"><i class="used" style="width:11.7%"></i></div>
    <p>The meter counts seconds. Stop the GPU and the bill stops too.</p></div>
</div>""", seed=21)

# 02 quote
page("02-quote-wallet", """
.q{flex:1;display:flex;flex-direction:column;justify-content:center;max-width:1500px}
.mark{font-size:220px;line-height:.6;font-weight:800;height:110px}
.qt{font-size:118px;font-weight:700;letter-spacing:-.045em;line-height:1.02}
.by{display:flex;align-items:center;gap:18px;margin-top:46px;font-size:30px;color:#a9bfb8}
.by .ln{width:64px;height:2px;background:#00c99a}
.chips{display:flex;gap:14px;margin-top:40px;flex-wrap:wrap}
""", f"""
<div class="q"><div class="mark grad">“</div>
<div class="qt">No email. No password.<br>No card. <span class="grad">Just a wallet.</span></div>
<div class="by"><span class="ln"></span>How you sign in to Tensora, live today on entertensora.com</div>
<div class="chips">{LIVE % 'Wallet sign-in'}{LIVE % 'USDC · HYPE · $TSRA top up'}{LIVE % 'Free signature, no gas'}</div>
</div>""", seed=33, t="4.1")

# 03 glossary
page("03-glossary", """
.gl{display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:46px}
.term{padding:30px 32px;display:flex;flex-direction:column;gap:12px}
.term b{font-size:38px;font-weight:650;letter-spacing:-.02em}
.term .ty{font-family:'Geist Mono',monospace;font-size:17px;letter-spacing:.18em;color:#7fd9bd;text-transform:uppercase}
.term p{font-size:23px;color:#a9bfb8;line-height:1.42}
""", """
<div class="kick">Glossary</div>
<div class="title">Tensora in <span class="grad">six words.</span></div>
<div class="gl">
  <div class="box term"><span class="ty">noun</span><b>Credit</b><p>Pays for $1 of list price on outputs and GPUs. Costs 0.70 USDC at launch.</p></div>
  <div class="box term"><span class="ty">noun</span><b>Elysium</b><p>The Hyperliquid L2 where you top up with USDC, HYPE or $TSRA.</p></div>
  <div class="box term"><span class="ty">noun</span><b>Receipt</b><p>A signed record of every charge, sealed hourly into a Merkle root anyone can verify.</p></div>
  <div class="box term"><span class="ty">noun</span><b>Per second</b><p>How GPU time is billed. The meter stops when the GPU stops.</p></div>
  <div class="box term"><span class="ty">noun</span><b>x402</b><p>HTTP 402 payments: an agent pays for one request with one signature.</p></div>
  <div class="box term"><span class="ty">noun</span><b>Burn</b><p>$TSRA behind used credits, sent hourly from the treasury to 0x…dEaD.</p></div>
</div>""", seed=41)

# 04 myth vs fact
page("04-myth-fact", """
.mf{display:flex;flex-direction:column;gap:16px;margin-top:44px}
.r{display:grid;grid-template-columns:1fr 1.25fr;gap:0;overflow:hidden;padding:0}
.r>div{padding:24px 30px;display:flex;align-items:center;gap:18px;font-size:28px}
.my{color:#a9bfb8;border-right:1px solid rgba(140,255,215,.12)}
.my s{text-decoration-color:#ff7a6b;text-decoration-thickness:3px}
.tag{font-family:'Geist Mono',monospace;font-size:16px;letter-spacing:.2em;padding:5px 10px;border-radius:8px;flex:none}
.tm{color:#ff9a8d;background:rgba(255,122,107,.12)}
.tf{color:#00c99a;background:rgba(0,201,154,.12)}
.fa{color:#eef8f4;font-weight:500}
.fa .soon,.fa .live{font-size:15px;padding:5px 10px;margin-left:auto}
""", f"""
<div class="kick">Myth vs fact</div>
<div class="title">Four things people <span class="grad">assume.</span></div>
<div class="mf">
  <div class="box r"><div class="my"><span class="tag tm">MYTH</span><s>You need an account</s></div><div class="fa"><span class="tag tf">FACT</span>Your wallet is your account{LIVE % 'Live'}</div></div>
  <div class="box r"><div class="my"><span class="tag tm">MYTH</span><s>You must hold $TSRA</s></div><div class="fa"><span class="tag tf">FACT</span>USDC and HYPE work too{LIVE % 'Live'}</div></div>
  <div class="box r"><div class="my"><span class="tag tm">MYTH</span><s>Idle GPUs keep billing</s></div><div class="fa"><span class="tag tf">FACT</span>Idle GPUs stop on their own{SOON % 'Soon'}</div></div>
  <div class="box r"><div class="my"><span class="tag tm">MYTH</span><s>You have to trust the bill</s></div><div class="fa"><span class="tag tf">FACT</span>Every charge has a verifiable receipt{LIVE % 'Live'}</div></div>
</div>""", seed=55)

# 05 built in the open
page("05-built-in-open", """
.g{display:grid;grid-template-columns:1fr 1.05fr;gap:56px;margin-top:40px;align-items:start}
.tree{padding:30px 36px;font-family:'Geist Mono',monospace;font-size:25px;line-height:1.85;color:#cfe6df}
.tree .h{color:#7fa69b;font-size:18px;letter-spacing:.2em;margin-bottom:8px}
.tree .d{color:#2fd4ff}.tree .c{color:#5d7a72}
.st{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.s{padding:26px 28px}
.s b{display:block;font-size:56px;font-weight:700;letter-spacing:-.03em}
.s span{font-size:22px;color:#a9bfb8}
.repo{margin-top:26px;display:inline-flex;gap:14px;align-items:center;font-family:'Geist Mono',monospace;font-size:26px;padding:16px 22px;border-radius:14px;border:1px solid rgba(0,201,154,.4);background:rgba(0,201,154,.08);color:#00c99a}
""", """
<div class="kick">Built in the open</div>
<div class="title">Read the code <span class="grad">behind the bill.</span></div>
<div class="g">
  <div class="box tree"><div class="h">GITHUB.COM/TSRA-COM/TENSORA</div>
    <div><span class="d">web/</span> <span class="c">· the site, 23 pages</span></div>
    <div><span class="d">server/</span> <span class="c">· Node.js, Hono, PostgreSQL</span></div>
    <div><span class="d">contracts/</span> <span class="c">· ReceiptRoots</span></div>
    <div><span class="d">brand/</span> <span class="c">· logo, images, videos</span></div>
    <div>README.md</div></div>
  <div><div class="st">
    <div class="box s"><b class="grad">81</b><span>server tests passing</span></div>
    <div class="box s"><b class="grad">5</b><span>contract tests passing</span></div>
    <div class="box s"><b class="grad">23</b><span>pages in web/</span></div>
    <div class="box s"><b class="grad">0</b><span>private keys on the server</span></div></div>
    <div class="repo">github.com/tsra-com/Tensora</div></div>
</div>""", seed=63)

# 06 AMA
page("06-ama", """
.qa{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-top:36px}
.it{padding:24px 28px}
.it .q{font-size:27px;font-weight:600;display:flex;gap:12px}
.it .q span{color:#00c99a;font-family:'Geist Mono',monospace}
.it .a{font-size:21.5px;color:#a9bfb8;margin-top:10px;line-height:1.42;padding-left:34px;overflow-wrap:anywhere}
""", f"""
<div class="kick">AMA · $TSRA</div>
<div class="title" style="font-size:72px">Your questions, <span class="grad">answered.</span></div>
<div class="qa">
  <div class="box it"><div class="q"><span>Q</span>Is $TSRA live?</div><div class="a">Yes, on Elysium: {CA}</div></div>
  <div class="box it"><div class="q"><span>Q</span>Do I need $TSRA to use Tensora?</div><div class="a">No. USDC and HYPE top ups work too.</div></div>
  <div class="box it"><div class="q"><span>Q</span>What can I do with $TSRA?</div><div class="a">Buy credits, and hold it for perks: 1M+ for 5% off, 10M+ for 10% off + 20 free images a day.</div></div>
  <div class="box it"><div class="q"><span>Q</span>How do burns work?</div><div class="a">Hourly, the $TSRA behind used credits goes to 0x…dEaD. First burns start as credits get used.</div></div>
  <div class="box it"><div class="q"><span>Q</span>When do GPUs and AI models open?</div><div class="a">They are built and launching soon, once the providers are connected.</div></div>
  <div class="box it"><div class="q"><span>Q</span>Will you DM me?</div><div class="a">Never. We never ask for your seed phrase either.</div></div>
</div>""", seed=77, disclaimer=True)

names = []
for name, css, body, seed, t, disc in PAGES:
    h = (HEAD.replace("@@CSS@@", css).replace("@@BODY@@", body).replace("@@SEED@@", str(seed)).replace("@@T@@", t)
         .replace("@@DISC@@", f'<div class="disc">{NFA}</div>' if disc else "")
         .replace("@@BB@@", "bottom:58px" if disc else ""))
    open(os.path.join(HERE, name + ".html"), "w").write(h)
    names.append(name)

js = os.path.join(BRAND, "images", "src", "tsra", "_shot.cjs")
subprocess.run(["node", js, HERE, OUT] + names, check=True)
from PIL import Image
for n in names:
    Image.open(os.path.join(OUT, n + ".png")).convert("RGB").save(os.path.join(OUT, n + ".jpg"), quality=85, optimize=True)
print("rendered", len(names))
