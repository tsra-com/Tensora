#!/usr/bin/env python3
"""Builds batch 3 of the content kit: brand/content-kit/batch3.html (relative media, open inside the repo)
and, with --standalone OUT, one self-contained HTML that loads media from GitHub via jsDelivr."""
import html, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOKEN = json.load(open(os.path.join(HERE, "..", "tsra-token.json")))
CA = TOKEN["ca"]
GH = "github.com/tsra-com/Tensora"
REPLY = f"Tensora is built in the open. Read the code, the docs and the roadmap:\n\n{GH}"
DISCLAIMER = "Not financial advice."
V = "../video/social/out/b3/tensora-b3-{}-pc.mp4"
I = "../images/out/b3/{}.jpg"

POSTS = [
 (1, "video", V.format("tsra-future"), "The future of $TSRA · 27 s", "pin", f"""Where $TSRA goes from here.

Live: the token, paying for credits, hourly burns, holder perks.
Next: GPUs and AI models open, agents pay with credits, receipt roots onchain.

Plans, not promises. No dates until they ship.

{DISCLAIMER}"""),
 (2, "image", I.format("07-tsra-road-ahead"), "The road ahead", "soon", """The $TSRA road ahead:

→ GPU rental, AI models and serverless go live
→ Every second or output bought with $TSRA feeds the burn
→ Agents pay with credits via x402 and MCP
→ Receipt roots posted onchain on Elysium

Plans, not promises."""),
 (3, "video", V.format("kinetic"), "Tensora in motion · 11 s", "live", """Rent GPUs by the second.
Pay for AI outputs per use.
Sign in with a wallet.

That's Tensora, the onchain GPU cloud on Elysium.

entertensora.com"""),
 (4, "image", I.format("01-gpu-second"), "Billed by the second", "soon", """A 7-minute job should cost 7 minutes.

Billed by the hour: 7 minutes of work, 53 minutes of paid waiting.
On Tensora the meter counts seconds. Stop the GPU and the bill stops too."""),
 (5, "image", I.format("08-tsra-flywheel"), "The usage loop", "live", f"""How $TSRA connects to real usage:

People and agents use compute → pay with $TSRA → credits get used → $TSRA burned hourly → holders get perks.

No supply targets. No price claims. Just usage you can verify onchain.

{DISCLAIMER}"""),
 (6, "video", V.format("which-tier"), "Which tier are you? · 16 s", "live", f"""Which $TSRA tier are you?

1M+ $TSRA → 5% off outputs and GPU time
10M+ $TSRA → 10% off + 20 free images a day

Read straight from your wallet balance. No staking, no lockup.

{DISCLAIMER}"""),
 (7, "image", I.format("02-quote-wallet"), "Just a wallet", "live", """No email. No password. Just a wallet.

Sign in to Tensora with one signature (Sign-In with Ethereum). Your wallet is your account, your credits and your receipts.

Live today on entertensora.com"""),
 (8, "video", V.format("first-60"), "Your first 60 seconds · 21 s", "live", """Your first 60 seconds on Tensora:

1. Connect a wallet
2. Sign in with one signature
3. Top up with USDC, HYPE or $TSRA
4. Credits land after onchain verification

entertensora.com"""),
 (9, "image", I.format("03-glossary"), "Tensora glossary", "live", """Tensora, in six words:

Credit: $1 of list price on outputs and GPUs
Elysium: the Hyperliquid L2 we build on
Receipt: a signed record of every charge
Per-second: how GPU time is billed
x402: one signature, one paid request
Burn: used $TSRA to 0x…dEaD"""),
 (10, "video", V.format("myth-fact"), "Myth vs fact · 19 s", "live", """Four myths about Tensora, busted:

✗ You need an account → a wallet is enough
✗ You must hold $TSRA → USDC and HYPE work too
✗ Idle GPUs keep billing → the meter stops with the GPU
✗ You have to trust the bill → hourly receipts you can verify"""),
 (11, "image", I.format("04-myth-fact"), "Myth vs fact", "live", """Myth: you must hold $TSRA to use Tensora.
Fact: you can top up with USDC or HYPE too.

$TSRA is an option with perks and burns, not a gate."""),
 (12, "video", V.format("security"), "Built safe · 23 s", "live", """How Tensora keeps your funds safe:

→ No key on the server can move user funds
→ Every deposit is verified onchain before credits land
→ Sign-in is a signature, never a transaction
→ We never DM first, never ask for a seed phrase"""),
 (13, "image", I.format("05-built-in-open"), "Built in the open", "live", """Read the code behind the bill.

The site, the server (Node.js, Hono, PostgreSQL), the ReceiptRoots contract and every brand file are public on GitHub, with tests passing.

0 server keys that can move user funds."""),
 (14, "video", V.format("behind-build"), "Behind the build · 17 s", "live", """Behind the build.

23 pages, a real backend, a double-entry credit ledger, onchain deposit checks, hourly Merkle receipts and a Solidity contract.

All open source. Built in public, shipped in steps."""),
 (15, "image", I.format("09-why-elysium"), "Why Elysium", "live", """Why Tensora builds on Elysium:

→ Kinetiq's L2 in the Hyperliquid ecosystem
→ Settles back to HyperEVM
→ HYPE pays for gas, no new gas token
→ USDC onchain, so deposits settle in dollars

Chain ID 99901."""),
 (16, "video", V.format("gpus-coming"), "GPUs are coming · 13 s", "soon", """GPUs and AI models are built and waiting.

The rental flow, per-second billing and the Playground are in place. They open as soon as the providers are connected.

Launching soon. We'll announce it here first."""),
 (17, "image", I.format("10-agent-economy"), "Agents that pay their own way", "soon", """Agents that pay their own way.

Each agent gets its own API key, a daily and total spend cap, and a kill switch only you can flip.

Pay per request with x402, connect over MCP, and rent GPUs within the budget you set."""),
 (18, "video", V.format("agent-economy"), "The agent economy · 29 s", "soon", """AI agents need compute, and a way to pay for it.

On Tensora an agent signs one x402 payment per request or calls Tensora as MCP tools, spending credits under caps you control.

Rolling out with GPUs and AI models."""),
 (19, "image", I.format("06-ama"), "AMA · $TSRA", "live", f"""$TSRA AMA, the short version:

Live? Yes, on Elysium.
Need it to use Tensora? No.
Perks? 1M+ for 5% off, 10M+ for 10% + 20 free images/day.
Burns? Hourly, to 0x…dEaD.
DMs? Never.

Ask more below.

{DISCLAIMER}"""),
 (20, "video", V.format("verify-receipt"), "Verify your receipt · 31 s", "pin", """Don't trust the bill. Verify it.

Every charge on Tensora is a signed receipt. Each hour the receipts are sealed into a Merkle root, so anyone can prove a charge was in the batch.

Onchain anchoring on Elysium is next."""),
]
over = [(p[3], len(p[5])) for p in POSTS if len(p[5]) > 280]
assert not over, f"captions over 280: {over}"
for p in POSTS:
    assert os.path.exists(os.path.join(HERE, p[2])), p[2]

BADGE = {"live": ("Live", "live"), "soon": ("Rolling out", "soon"), "pin": ("Pin to profile", "pin")}


def page(base_media):
    cards = []
    for day, kind, f, title, status, cap in POSTS:
        src = base_media(f)
        if kind == "video":
            poster = base_media("posters/b3/" + os.path.basename(f).replace(".mp4", ".jpg"))
            media = f'<video src="{src}" poster="{poster}" controls preload="none" playsinline></video>'
        else:
            media = f'<img src="{src}" alt="{html.escape(title)}" loading="lazy">'
        b, cls = BADGE[status]
        cards.append(f'''<article class="post" data-kind="{kind}">
  <div class="media">{media}<span class="kind">{'▶ Video' if kind == 'video' else '▣ Image'}</span></div>
  <div class="body">
    <div class="row"><span class="day">Day {day}</span><span class="badge {cls}">{b}</span></div>
    <h3>{html.escape(title)}</h3>
    <div class="cap"><pre>{html.escape(cap)}</pre><button class="copy" data-text="{html.escape(cap)}">Copy caption</button></div>
    <div class="cap reply"><div class="lbl">Reply with</div><pre>{html.escape(REPLY)}</pre><button class="copy" data-text="{html.escape(REPLY)}">Copy reply</button></div>
    <div class="row foot"><span class="len">{len(cap)}/280</span><a class="dl" href="{src}" target="_blank" rel="noopener">Download {kind}</a></div>
  </div>
</article>''')
    tpl = open(os.path.join(HERE, "index.html")).read()
    head = tpl[:tpl.index('<div class="wrap">')]
    head = head.replace("<title>Tensora content kit</title>", "<title>Tensora posts · batch 3</title>")
    logo = open(os.path.join(HERE, "..", "tensora-logo.svg")).read().replace("<svg ", '<svg width="40" height="40" ', 1)
    head = re.sub(r'<link rel="icon"[^>]*>', '<link rel="icon" href="https://entertensora.com/assets/favicon.svg" type="image/svg+xml">', head)
    script = tpl[tpl.index("<script>"):]
    return head + f'''<div class="wrap">
<header>{logo}<h1>Batch 3 · <span class="grad">the future of $TSRA</span></h1></header>
<p class="lead">20 new posts for X, none repeated from earlier kits, about where Tensora and $TSRA go next: 10 images and 10 videos (1920×1080), each with a caption under 280 characters and a reply that links the GitHub repository. Post one per day, in order. The official contract on Elysium is <code style="word-break:break-all">{CA}</code>.</p>
<div class="tips">
  <div class="tip"><b>1. Post</b>Attach the image or video, paste the caption, post.</div>
  <div class="tip"><b>2. Reply</b>Open your post, tap Reply, paste the GitHub reply.</div>
  <div class="tip"><b>3. Pin</b>Pin Day 1 (the future of $TSRA) now, and Day 20 at the end.</div>
  <div class="tip"><b>Honesty</b>"Live" works today. "Rolling out" is planned: say so, never promise price or profit.</div>
</div>
<div class="bar"><button class="on" data-f="all">All 20</button><button data-f="video">Videos</button><button data-f="image">Images</button></div>
<div class="grid">
{chr(10).join(cards)}
</div>
<footer>{DISCLAIMER} $TSRA is a utility token with no promise of value. Music is synthesized for Tensora. Files live in <code>brand/images/out/b3</code> and <code>brand/video/social/out/b3</code> of the repository.</footer>
</div>
''' + script


rel = lambda f: f
open(os.path.join(HERE, "batch3.html"), "w").write(page(rel))
if "--standalone" in sys.argv:
    out = sys.argv[sys.argv.index("--standalone") + 1]
    sha = subprocess.check_output(["git", "-C", HERE, "rev-parse", "--short=12", "HEAD"], text=True).strip()
    cdn = f"https://cdn.jsdelivr.net/gh/tsra-com/Tensora@{sha}/brand/"
    def abs_(f):
        f = f.replace("../", "")
        return cdn + (f if not f.startswith("posters/") else "content-kit/" + f)
    s = page(abs_)
    fb = '''<script>
(function(){
  const CDN = /^https:\\/\\/cdn\\.jsdelivr\\.net\\/gh\\/tsra-com\\/Tensora@([^/]+)\\//;
  const alt = u => u.replace(CDN, "https://raw.githubusercontent.com/tsra-com/Tensora/$1/");
  function fix(el){ const u = el.getAttribute("src"); if (u && CDN.test(u) && !el.dataset.fb) { el.dataset.fb = 1; el.setAttribute("src", alt(u)); if (el.tagName === "VIDEO") el.load(); } }
  document.addEventListener("error", e => { if (e.target.tagName === "IMG" || e.target.tagName === "VIDEO") fix(e.target); }, true);
  document.querySelectorAll("video[poster]").forEach(v => { const i = new Image(); i.onerror = () => { const u = v.getAttribute("poster"); if (CDN.test(u)) v.setAttribute("poster", alt(u)); }; i.src = v.getAttribute("poster"); });
})();
</script></body>'''
    s = s.replace("</body>", fb, 1)
    open(out, "w").write(s)
    print("standalone", out, len(s))
print("posts", len(POSTS), "max caption", max(len(p[5]) for p in POSTS))
