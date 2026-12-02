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
.cmp,.gl,.mf,.g,.qa,.rd,.ew,.ae{margin-top:auto!important;margin-bottom:auto}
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
.b3t{font-family:'Geist Mono',monospace;font-size:16px;letter-spacing:.2em;padding:5px 10px;border-radius:8px;flex:none}
.tm{color:#ff9a8d;background:rgba(255,122,107,.12)}
.tf{color:#00c99a;background:rgba(0,201,154,.12)}
.fa{color:#eef8f4;font-weight:500}
.fa .soon,.fa .live{font-size:15px;padding:5px 10px;margin-left:auto}
""", f"""
<div class="kick">Myth vs fact</div>
<div class="title">Four things people <span class="grad">assume.</span></div>
<div class="mf">
  <div class="box r"><div class="my"><span class="b3t tm">MYTH</span><s>You need an account</s></div><div class="fa"><span class="b3t tf">FACT</span>Your wallet is your account{LIVE % 'Live'}</div></div>
  <div class="box r"><div class="my"><span class="b3t tm">MYTH</span><s>You must hold $TSRA</s></div><div class="fa"><span class="b3t tf">FACT</span>USDC and HYPE work too{LIVE % 'Live'}</div></div>
  <div class="box r"><div class="my"><span class="b3t tm">MYTH</span><s>Idle GPUs keep billing</s></div><div class="fa"><span class="b3t tf">FACT</span>Idle GPUs stop on their own{SOON % 'Soon'}</div></div>
  <div class="box r"><div class="my"><span class="b3t tm">MYTH</span><s>You have to trust the bill</s></div><div class="fa"><span class="b3t tf">FACT</span>Every charge has a verifiable receipt{LIVE % 'Live'}</div></div>
</div>""", seed=55, disclaimer=True)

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
    <div class="box s"><b class="grad">85</b><span>server tests passing</span></div>
    <div class="box s"><b class="grad">5</b><span>contract tests passing</span></div>
    <div class="box s"><b class="grad">23</b><span>pages in web/</span></div>
    <div class="box s"><b class="grad">0</b><span>server keys that can move funds</span></div></div>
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

# 07 road ahead
page("07-tsra-road-ahead", """
.rd{position:relative;display:grid;grid-template-columns:repeat(3,1fr);gap:26px;margin-top:64px}
.rd .line{position:absolute;left:40px;right:40px;top:23px;height:3px;background:linear-gradient(90deg,#00c99a,#2fd4ff 50%,rgba(255,207,74,.6));z-index:0}
.st7{position:relative;z-index:1}
.dot{width:48px;height:48px;border-radius:50%;border:3px solid;display:flex;align-items:center;justify-content:center;background:#03140f}
.dot i{width:16px;height:16px;border-radius:50%}
.ph{display:flex;align-items:center;gap:16px;margin:24px 0 16px}
.ph b{font-size:46px;font-weight:700;letter-spacing:-.03em}
.ph .live,.ph .soon{font-size:15px;padding:5px 11px}
.st7 .box{padding:26px 30px}
.st7 ul{list-style:none;display:flex;flex-direction:column;gap:14px}
.st7 li{font-size:24px;line-height:1.38;color:#cfe6df;display:flex;gap:12px}
.st7 li::before{content:"";width:9px;height:9px;border-radius:50%;margin-top:12px;flex:none;background:var(--c)}
.pl{position:absolute;right:120px;top:110px;font-family:'Geist Mono',monospace;font-size:18px;letter-spacing:.16em;color:#ffcf4a;padding:8px 14px;border:1px dashed rgba(255,207,74,.5);border-radius:10px}
""", f"""
<div class="kick">$TSRA · Roadmap</div>
<div class="title">The road ahead <span class="grad">for $TSRA.</span></div>
<div class="pl">PLANS, NOT PROMISES · NO DATES UNTIL THEY SHIP</div>
<div class="rd"><div class="line"></div>
  <div class="st7" style="--c:#00c99a"><div class="dot" style="border-color:#00c99a"><i style="background:#00c99a"></i></div>
    <div class="ph"><b>Now</b>{LIVE % 'Live'}</div>
    <div class="box"><ul><li>Pay for credits with $TSRA</li><li>Hourly burns of $TSRA behind used credits</li><li>Holder perks: 5% and 10% off, free daily images</li></ul></div></div>
  <div class="st7" style="--c:#2fd4ff"><div class="dot" style="border-color:#2fd4ff"><i style="background:#2fd4ff"></i></div>
    <div class="ph"><b>Next</b><span class="live" style="color:#2fd4ff;border-color:rgba(47,212,255,.45);background:rgba(47,212,255,.1)"><i style="background:#2fd4ff"></i>Building</span></div>
    <div class="box"><ul><li>GPU rental, AI models and serverless go live</li><li>Every second or output bought with $TSRA feeds the burn</li><li>Agents pay with credits via x402 and MCP</li></ul></div></div>
  <div class="st7" style="--c:#ffcf4a"><div class="dot" style="border-color:#ffcf4a"><i style="background:#ffcf4a"></i></div>
    <div class="ph"><b>Later</b>{SOON % 'Planned'}</div>
    <div class="box"><ul><li>Receipt roots posted onchain on Elysium</li><li>More holder perks, published before launch</li></ul></div></div>
</div>""", seed=88, disclaimer=True)

# 08 flywheel
page("08-tsra-flywheel", """
.fw{flex:1;display:flex;align-items:center;gap:70px;margin-top:10px}
.fw .txt{width:560px;flex:none}
.fw .txt p{font-size:27px;color:#a9bfb8;line-height:1.45;margin-top:22px}
.ring{position:relative;width:820px;height:680px;flex:none}
.ring svg{position:absolute;inset:0}
.nd{position:absolute;width:270px;transform:translate(-50%,-50%);padding:18px 20px;text-align:center}
.nd .n{font-family:'Geist Mono',monospace;font-size:16px;letter-spacing:.2em;color:#7fd9bd}
.nd b{display:block;font-size:26px;font-weight:600;margin-top:6px;line-height:1.2}
.ctr{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);text-align:center;font-family:'Geist Mono',monospace;font-size:20px;letter-spacing:.2em;color:#7fa69b;line-height:1.6}
""", """
<div class="kick">$TSRA · Usage loop</div>
<div class="title">How $TSRA connects <span class="grad">to real usage.</span></div>
<div class="fw">
  <div class="txt"><p>The loop runs on compute people and agents actually use. More use means more credits spent, which means more $TSRA burned, every hour, onchain.</p>
  <p style="font-size:22px;color:#7fa69b">No supply targets. No price claims. Just usage you can verify.</p></div>
  <div class="ring">
    <svg viewBox="0 0 820 680"><defs><linearGradient id="gq" x1="0" x2="1"><stop offset="0" stop-color="#00c99a"/><stop offset="1" stop-color="#2fd4ff"/></linearGradient>
    <marker id="ah" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#2fd4ff"/></marker></defs>
    <ellipse cx="410" cy="340" rx="300" ry="255" fill="none" stroke="url(#gq)" stroke-width="3" stroke-dasharray="10 10" opacity=".7"/>
    <path d="M-10 -7L12 0L-10 7L-5 0z" fill="#2fd4ff" transform="translate(560 119) rotate(26)"/><path d="M-10 -7L12 0L-10 7L-5 0z" fill="#2fd4ff" transform="translate(710 340) rotate(90)"/><path d="M-10 -7L12 0L-10 7L-5 0z" fill="#2fd4ff" transform="translate(560 561) rotate(154)"/><path d="M-10 -7L12 0L-10 7L-5 0z" fill="#2fd4ff" transform="translate(260 561) rotate(-154)"/><path d="M-10 -7L12 0L-10 7L-5 0z" fill="#2fd4ff" transform="translate(110 340) rotate(-90)"/><path d="M-10 -7L12 0L-10 7L-5 0z" fill="#2fd4ff" transform="translate(260 119) rotate(-26)"/>
    </svg>
    <div class="ctr"><span style="font-size:44px;color:#2fd4ff">↻</span><br>THE LOOP</div>
    <div class="box nd" style="left:410px;top:85px"><div class="n">01</div><b>People &amp; agents use compute</b></div>
    <div class="box nd" style="left:690px;top:215px"><div class="n">02</div><b>Pay with $TSRA</b></div>
    <div class="box nd" style="left:690px;top:465px"><div class="n">03</div><b>Credits get used</b></div>
    <div class="box nd" style="left:410px;top:595px"><div class="n">04</div><b>$TSRA burned hourly</b></div>
    <div class="box nd" style="left:130px;top:465px"><div class="n">05</div><b>Holders get perks</b></div>
    <div class="box nd" style="left:130px;top:215px"><div class="n">06</div><b>More people &amp; agents use it</b></div>
  </div>
</div>""", seed=99, disclaimer=True)

# 09 why Elysium (facts from elysium.kinetiq.xyz/docs, as cited in server/src/config.js)
page("09-why-elysium", """
.ew{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-top:48px}
.f9{padding:28px 32px;display:flex;gap:24px;align-items:flex-start}
.f9 .ic{width:68px;height:68px;border-radius:18px;flex:none;display:flex;align-items:center;justify-content:center;font-family:'Geist Mono',monospace;font-size:24px;font-weight:600;background:rgba(0,201,154,.12);color:#00c99a}
.f9 b{display:block;font-size:32px;font-weight:650;letter-spacing:-.02em}
.f9 p{font-size:23px;color:#a9bfb8;margin-top:8px;line-height:1.4}
.ew{margin-bottom:0!important}.src{margin-bottom:auto;margin-top:26px;font-family:'Geist Mono',monospace;font-size:19px;color:#7fa69b;letter-spacing:.06em}
""", """
<div class="kick">Why Elysium</div>
<div class="title">Why Tensora builds <span class="grad">on Elysium.</span></div>
<div class="ew">
  <div class="box f9"><div class="ic">L2</div><div><b>An L2 for Hyperliquid</b><p>Elysium is Kinetiq's Layer 2 in the Hyperliquid ecosystem.</p></div></div>
  <div class="box f9"><div class="ic">⇣</div><div><b>Settles to HyperEVM</b><p>Activity on Elysium settles back to HyperEVM.</p></div></div>
  <div class="box f9"><div class="ic">gas</div><div><b>HYPE pays for gas</b><p>No new gas token to buy. HYPE top ups on Tensora use it too.</p></div></div>
  <div class="box f9"><div class="ic">$</div><div><b>USDC onchain</b><p>USDC lives on Elysium, so deposits settle in dollars.</p></div></div>
</div>
<div class="src">CHAIN ID 99901 · SOURCE: ELYSIUM.KINETIQ.XYZ/DOCS</div>""", seed=111)

# 10 agent economy
page("10-agent-economy", """
.ae{display:grid;grid-template-columns:1fr 1.15fr;gap:30px;margin-top:44px}
.col{padding:30px 34px}
.col .hd{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}
.col .hd span.k{font-family:'Geist Mono',monospace;font-size:19px;letter-spacing:.2em;color:#7fa69b}
.col ul{list-style:none;display:flex;flex-direction:column;gap:18px}
.col li{font-size:27px;line-height:1.35;display:flex;gap:14px}
.col li::before{content:"";width:10px;height:10px;border-radius:50%;margin-top:13px;flex:none;background:var(--c)}
.col li small{display:block;font-size:21px;color:#93a8a2;margin-top:4px}
""", f"""
<div class="kick">Agents on Tensora</div>
<div class="title">Agents that pay <span class="grad">their own way.</span></div>
<div class="ae">
  <div class="box col" style="--c:#00c99a;border-color:rgba(0,201,154,.4)"><div class="hd"><span class="k">TODAY</span>{LIVE % 'Live'}</div>
    <ul><li><div>Its own API key<small>One key per agent, revoke any time</small></div></li>
    <li><div>A daily spend cap<small>Plus a total cap, set by you</small></div></li>
    <li><div>A kill switch<small>Only the owner can flip it</small></div></li></ul></div>
  <div class="box col" style="--c:#ffcf4a"><div class="hd"><span class="k">NEXT</span>{SOON % 'Launching soon'}</div>
    <ul><li><div>Pay per request with x402<small>One signature, no account</small></div></li>
    <li><div>Connect over MCP<small>Tensora as tools inside your agent</small></div></li>
    <li><div>Rent GPUs and make outputs on its own<small>Within the budget you set</small></div></li></ul></div>
</div>""", seed=123)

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
