#!/usr/bin/env python3
"""Builds the $TSRA content kit: brand/content-kit/tsra.html (relative media, open inside the repo)
and, with --standalone OUT, one self-contained HTML that loads media from GitHub via jsDelivr."""
import html, json, os, re, subprocess, sys

HERE = os.path.dirname(os.path.abspath(__file__))
TOKEN = json.load(open(os.path.join(HERE, "..", "tsra-token.json")))
CA = TOKEN["ca"]
GH = "github.com/tsra-com/Tensora"
REPLY = f"Tensora is built in the open. Read the code, the docs and the roadmap:\n\n{GH}"
DISCLAIMER = "Not financial advice."
V = "../video/social/out/tsra/tensora-{}-pc.mp4"
I = "../images/out/tsra/{}.jpg"

POSTS = [
 (1, "video", V.format("t2-live"), "$TSRA is live · 10 s", "pin", f"""$TSRA is live on Elysium.

The token of Tensora, the onchain GPU cloud.

Official contract:
{CA}

Only trust this address, shown on entertensora.com and here.

{DISCLAIMER}"""),
 (2, "image", I.format("02-official-ca"), "Official contract address", "live", f"""The only official $TSRA:

{CA}
Network: Elysium (Hyperliquid L2)

Match it with entertensora.com, character by character. Any other address is not ours."""),
 (3, "image", I.format("01-tsra-intro"), "Meet $TSRA", "live", """Meet $TSRA, the token of the onchain GPU cloud.

Tensora lets people and AI agents rent GPUs by the second and pay for AI outputs per use, with a wallet as the account.

$TSRA connects to that, and we'll ship it in steps."""),
 (4, "video", V.format("t1-sting"), "$TSRA sting · 7 s", "live", """$TSRA.

The token of Tensora.

entertensora.com"""),
 (5, "image", I.format("03-three-uses"), "Three uses", "soon", """What $TSRA is for:

01 Pay for compute: top up credits with $TSRA
02 Burn on use: $TSRA behind used credits is burned
03 Holder perks: discounts and free daily outputs

All three are rolling out. We'll announce each one as it ships."""),
 (6, "video", V.format("t6-three-uses"), "Three uses · 20 s", "soon", """Pay. Burn. Perks.

Three things $TSRA is built to do on Tensora, rolling out one by one:

→ Pay for GPUs and AI models
→ Burn the $TSRA behind used credits
→ Unlock holder discounts and free outputs"""),
 (7, "image", I.format("04-pay-with-tsra"), "Pay with $TSRA", "soon", """From token to compute.

Your wallet → $TSRA → credits → GPUs and AI models.

USDC and HYPE top ups are live today. Paying with $TSRA is the next payment option, rolling out soon."""),
 (8, "video", V.format("t3-pay"), "Pay with $TSRA · 12 s", "soon", """One more way to top up.

Soon you'll be able to buy Tensora credits with $TSRA, right next to USDC and HYPE, and spend them on GPUs, AI models and agents.

Rolling out."""),
 (9, "image", I.format("05-burn"), "Burned on use", "soon", """Used credits, burned $TSRA.

When credits bought with $TSRA are used, the $TSRA behind them goes to the dead address, in a public transaction anyone can check.

Planned, and we'll publish the schedule before it starts."""),
 (10, "video", V.format("t4-burn"), "Burn · 15 s", "soon", """Every credit bought with $TSRA and spent on compute means $TSRA sent to the dead address.

Burns will run on a published schedule, each one an onchain transaction you can verify.

Planned."""),
 (11, "image", I.format("06-holder-perks"), "Holder perks", "soon", """Hold $TSRA. Make more for less.

Planned perks for holders on Tensora:
→ Lower prices on outputs and GPU time
→ A free daily allowance in the Playground

Thresholds will be published before perks go live."""),
 (12, "video", V.format("t5-perks"), "Holder perks · 18 s", "soon", """Perks for $TSRA holders are on the way:

→ Discounts on GPUs and AI outputs
→ Free daily images and clips in the Playground

Planned. Thresholds and details come before launch."""),
 (13, "image", I.format("07-anti-scam"), "Fakes will copy the name", "live", f"""Fakes will copy the name.

Anyone can deploy a token called TSRA. Only one is ours:
{CA}

Official sources: entertensora.com and @entertensora. We never DM first."""),
 (14, "video", V.format("t7-anti-scam"), "Stay safe · 24 s", "live", """Stay safe with $TSRA:

→ One official address, on entertensora.com and @entertensora
→ We never DM you first
→ We never ask for your seed phrase
→ Check the address character by character, not just the first and last few"""),
 (15, "image", I.format("08-where-tsra-fits"), "Where $TSRA fits", "soon", """One token inside the Tensora stack.

Your wallet signs in, Tensora keeps credits and hourly receipts, and GPUs and models run behind it.

$TSRA plugs in as payment, burn and perks, rolling out step by step."""),
 (16, "video", V.format("t8-explainer"), "Explainer · 28 s", "soon", f"""How $TSRA fits into Tensora, in 28 seconds.

Live today: wallet sign-in, USDC and HYPE top ups, hourly receipts.
Rolling out: pay with $TSRA, burns, holder perks.

{DISCLAIMER}"""),
 (17, "image", I.format("09-token-roadmap"), "Token roadmap", "live", """Shipped in order:

Now: $TSRA live, contract published, USDC and HYPE top ups on Tensora
Next: pay for credits with $TSRA, burns of used $TSRA
Then: holder discounts and free daily outputs"""),
 (18, "video", V.format("t9-roadmap"), "Roadmap · 32 s", "soon", """The $TSRA roadmap:

Now → token live, contract on entertensora.com
Next → pay with $TSRA, burns
Then → holder perks

GPU rental, AI models and agents land on Tensora along the way."""),
 (19, "image", I.format("10-safety-rules"), "Three rules", "live", """Keep your $TSRA safe:

01 We never DM first.
02 Never share your seed phrase. No one from Tensora will ever ask.
03 One official contract address, on entertensora.com and @entertensora."""),
 (20, "video", V.format("t10-story"), "The $TSRA story · 40 s", "pin", f"""The $TSRA story.

Tensora is the onchain GPU cloud: your wallet is your account, compute is billed by the second, outputs by the use.

$TSRA is its token, live on Elysium, with payments, burns and perks rolling out.

{DISCLAIMER}"""),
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
            poster = base_media("posters/tsra/" + os.path.basename(f).replace(".mp4", ".jpg"))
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
    head = head.replace("<title>Tensora content kit</title>", "<title>$TSRA content kit</title>")
    logo = open(os.path.join(HERE, "..", "tensora-logo.svg")).read().replace("<svg ", '<svg width="40" height="40" ', 1)
    head = re.sub(r'<link rel="icon"[^>]*>', '<link rel="icon" href="https://entertensora.com/assets/favicon.svg" type="image/svg+xml">', head)
    script = tpl[tpl.index("<script>"):]
    return head + f'''<div class="wrap">
<header>{logo}<h1><span class="grad">$TSRA</span> content kit</h1></header>
<p class="lead">20 posts about $TSRA for X: 10 images and 10 videos (1920×1080), each with a caption under 280 characters and a reply that links the GitHub repository. Post one per day, in order. The official contract on Elysium is <code style="word-break:break-all">{CA}</code>.</p>
<div class="tips">
  <div class="tip"><b>1. Post</b>Attach the image or video, paste the caption, post.</div>
  <div class="tip"><b>2. Reply</b>Open your post, tap Reply, paste the GitHub reply.</div>
  <div class="tip"><b>3. Pin</b>Pin Day 1 now, and Day 20 at the end of the run.</div>
  <div class="tip"><b>Honesty</b>"Live" works today. "Rolling out" is planned: say so, never promise price or profit.</div>
</div>
<div class="bar"><button class="on" data-f="all">All 20</button><button data-f="video">Videos</button><button data-f="image">Images</button></div>
<div class="grid">
{chr(10).join(cards)}
</div>
<footer>{DISCLAIMER} $TSRA is a utility token with no promise of value. Music is synthesized for Tensora. Files live in <code>brand/images/out/tsra</code> and <code>brand/video/social/out/tsra</code> of the repository.</footer>
</div>
''' + script


rel = lambda f: f
open(os.path.join(HERE, "tsra.html"), "w").write(page(rel))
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
