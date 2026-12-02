#!/usr/bin/env python3
"""Builds brand/content-kit/index.html: every Tensora social post (image or video) with its caption,
a copy button, the GitHub reply, a download link and a posting schedule. Media are referenced relatively
(../images/out, ../video/social/out), so open the file from inside the repository or the zip."""
import html, json, os

GH = "github.com/tsra-com/Tensora"
REPLY = f"Tensora is built in the open. Read the code, the docs and the roadmap:\n\n{GH}"

POSTS = [
 # day, kind, file, title, status, caption
 (1, "video", "../video/social/out/tensora-v5-manifesto-pc.mp4", "Manifesto · 30 s", "pin", """The GPU rush is real. But compute is still locked behind sign-ups, contracts and monthly bills.

We're building Tensora: the onchain GPU cloud where your wallet is your account.

Any GPU, by the second.
Any model, by the output.
Any agent, by the request.

Coming soon."""),
 (2, "image", "../images/out/01-wallet-account.jpg", "Wallet is your account", "live", """No email. No password. Your wallet is your Tensora account.

Sign in with one free signature (no gas), then top up with USDC or HYPE on Elysium.

Works with MetaMask, Bitget, OKX, Rabby, Trust and Coinbase Wallet.

Live now → entertensora.com"""),
 (3, "video", "../video/social/out/tensora-v4-top-up-pc.mp4", "Top up · 20 s", "live", """No card. No sign-up form. Just a wallet.

Connect MetaMask, Bitget, OKX or Rabby, sign in for free (no gas), then top up with USDC or HYPE on Elysium.

Every deposit is checked onchain before a single credit lands.

Top up is live → entertensora.com"""),
 (4, "image", "../images/out/04-how-it-works.jpg", "How it works", "soon", """Three steps. No sign-up form.

1. Connect your wallet: one free signature.
2. Top up with USDC or HYPE: verified onchain.
3. Create or rent: AI outputs per use, or a whole GPU by the second.

Steps 1 and 2 are live today. Step 3 is launching soon."""),
 (5, "video", "../video/social/out/tensora-v1-per-second-pc.mp4", "Per second · 8 s", "soon", """Most GPU clouds bill you by the hour, idle or not.

On Tensora you rent a whole GPU, from an RTX 4090 to a B200, with SSH and Jupyter, and the meter counts seconds. Stop it and the bill stops too.

GPU rental is launching soon."""),
 (6, "image", "../images/out/02-gpu-lineup.jpg", "GPU lineup", "soon", """From RTX 4090 to B300.

A whole GPU with SSH and Jupyter: RTX 4090, RTX 5090, RTX 6000 Ada, L40S, A100, H100, H200, B200 and B300.

Billed by the second, stopped automatically when idle.

Launching soon on Tensora."""),
 (7, "video", "../video/social/out/tensora-v7-idle-stop-pc.mp4", "Idle stop · 9 s", "soon", """Forgot to shut down your GPU? Tensora does it for you.

When a GPU sits idle, it stops on its own, and so does your bill.

No more waking up to a night of paid idle time.

Launching soon."""),
 (8, "video", "../video/social/out/tensora-v2-every-output-pc.mp4", "Every output · 12 s", "soon", """Images. Video. Voice. 3D.

One credit balance pays for every model on Tensora, and every output has its own price. No subscription, no seats, nothing to cancel.

Top up once, then make whatever you need.

Models are launching soon."""),
 (9, "image", "../images/out/03-comparison.jpg", "Comparison", "soon", """GPU cloud, rethought.

Typical: email and password, a card, hourly billing, paying while idle, monthly plans, invoices.

Tensora: your wallet, USDC or HYPE, per-second billing, auto-stop when idle, pay per output, verifiable receipts."""),
 (10, "video", "../video/social/out/tensora-v8-never-started-pc.mp4", "Never started · 10 s", "soon", """If the GPU never starts, you never pay.

Tensora moves you to another GPU or puts your credits back automatically. No support ticket, no waiting.

Launching soon."""),
 (11, "video", "../video/social/out/tensora-v3-agents-pc.mp4", "Agents · 15 s", "soon", """Your agent needs a GPU. Let it rent one, on a budget you set.

Each agent key gets a daily cap and a kill switch only you control. Agents can pay per request with x402 or connect once over MCP.

GPUs and models for agents, launching soon."""),
 (12, "image", "../images/out/05-stack.jpg", "Stack", "soon", """How Tensora fits together:

Your wallet → Tensora (credits, budgets, receipts)
→ GPUs via Runpod · models via fal.ai
→ deposits settled on Elysium, the Hyperliquid L2
→ agents via x402 and MCP

Wallet and deposits are live. The rest is launching soon."""),
 (13, "video", "../video/social/out/tensora-v9-receipts-pc.mp4", "Receipts · 14 s", "live", """Every charge on Tensora gets a receipt.

Each hour, all receipts are sealed into one Merkle root. Anyone can take a receipt and its proof and check it is in that hour's root.

Hourly receipts are live. Posting the roots onchain is next."""),
 (14, "image", "../images/out/06-receipts.jpg", "Receipts", "live", """Every charge. A receipt you can check.

1. Every output, rental and deposit gets a signed receipt.
2. Each hour, receipts are sealed into one Merkle root.
3. Anyone can verify a receipt with its proof.

Don't trust the bill. Verify it."""),
 (15, "video", "../video/social/out/tensora-v10-how-it-works-pc.mp4", "How it works · 18 s", "soon", """From wallet to compute in three steps:

01 Connect a wallet: MetaMask, Bitget, OKX, Rabby
02 Top up with USDC or HYPE on Elysium
03 Pick a GPU or a model

01 and 02 are live today → entertensora.com"""),
 (16, "video", "../video/social/out/tensora-v11-compare-pc.mp4", "Compare · 22 s", "soon", """Typical GPU cloud vs Tensora:

Account: email + card → your wallet
Billing: by the hour → by the second
Idle GPU: keeps billing → stops itself
Failed start: support ticket → not charged

Launching soon."""),
 (17, "video", "../video/social/out/tensora-v12-serverless-pc.mp4", "Serverless · 25 s", "soon", """Deploy your own model behind one endpoint.

Pick a Hugging Face model or your own image, choose a GPU, and Tensora scales it to zero when no one is calling. You pay per execution second. Idle costs nothing.

Serverless is launching soon."""),
 (18, "image", "../images/out/07-roadmap.jpg", "Roadmap", "live", """Where Tensora stands today:

Live: wallet sign-in, USDC & HYPE top up, credits ledger, hourly receipts.
Next: GPU rental, AI models, serverless, x402 for agents, receipt roots onchain.
Later: $TSRA token features.

We'll ship in public."""),
 (19, "video", "../video/social/out/tensora-v13-day-in-the-life-pc.mp4", "A day with Tensora · 35 s", "soon", """A day with Tensora:

09:00 Connect a wallet
09:02 Top up with HYPE
09:15 Generate concept images
10:00 Rent an H100 for a fine-tune
12:40 Idle, so it stopped
13:00 Agent batch job on a budget

The first two work today. The rest is launching soon."""),
 (20, "video", "../video/social/out/tensora-v6-logo-sting-pc.mp4", "Logo sting · 6 s", "pin", """Tensora.

The onchain GPU cloud.

entertensora.com"""),
]

for _, kind, f, *_ in POSTS:
    p = os.path.join(os.path.dirname(__file__), f)
    assert os.path.exists(p), f"missing {f}"

over = [(t, len(c)) for _, _, _, t, _, c in POSTS if len(c) > 280]
assert not over, f"captions over 280 characters: {over}"

BADGE = {"live": ("Live", "live"), "soon": ("Launching soon", "soon"), "pin": ("Pin to profile", "pin")}
cards = []
for day, kind, f, title, status, cap in POSTS:
    poster = "posters/" + os.path.basename(f).replace(".mp4", ".jpg")
    media = (f'<video src="{f}" poster="{poster}" controls preload="none" playsinline></video>' if kind == "video"
             else f'<img src="{f}" alt="{html.escape(title)}" loading="lazy">')
    b, cls = BADGE[status]
    cards.append(f'''<article class="post" data-kind="{kind}">
  <div class="media">{media}<span class="kind">{'▶ Video' if kind == 'video' else '▣ Image'}</span></div>
  <div class="body">
    <div class="row"><span class="day">Day {day}</span><span class="badge {cls}">{b}</span></div>
    <h3>{html.escape(title)}</h3>
    <div class="cap"><pre>{html.escape(cap)}</pre><button class="copy" data-text="{html.escape(cap)}">Copy caption</button></div>
    <div class="cap reply"><div class="lbl">Reply with</div><pre>{html.escape(REPLY)}</pre><button class="copy" data-text="{html.escape(REPLY)}">Copy reply</button></div>
    <div class="row foot"><span class="len">{len(cap)}/280</span><a class="dl" href="{f}" download>Download {kind}</a></div>
  </div>
</article>''')

page = f'''<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tensora content kit</title>
<link rel="icon" href="../../web/assets/favicon.svg" type="image/svg+xml">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&display=swap" rel="stylesheet">
<style>
:root{{--bg:#000507;--card:#071513;--line:rgba(140,255,215,.14);--ink:#eaf6f2;--ink2:#93a8a2;--g1:#00c99a;--g2:#2fd4ff;--g3:#a6f04a;--g4:#ffcf4a}}
*{{box-sizing:border-box;margin:0;padding:0}}
body{{font-family:Geist,system-ui,sans-serif;background:linear-gradient(180deg,#000307,#00171a 40%,#003a34 85%,#00574a);background-attachment:fixed;color:var(--ink);min-height:100vh}}
a{{color:inherit}}
.wrap{{max-width:1240px;margin:0 auto;padding:40px 20px 80px}}
header{{display:flex;align-items:center;gap:14px;flex-wrap:wrap}}
header img{{width:40px;height:40px}}
header h1{{font-size:clamp(28px,4vw,44px);letter-spacing:-.03em}}
.grad{{background:linear-gradient(90deg,var(--g2),var(--g1) 35%,var(--g3) 68%,var(--g4));-webkit-background-clip:text;background-clip:text;color:transparent}}
.lead{{color:var(--ink2);font-size:17px;line-height:1.6;margin:14px 0 26px;max-width:820px}}
.tips{{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:10px;margin-bottom:26px}}
.tip{{background:rgba(3,20,17,.7);border:1px solid var(--line);border-radius:14px;padding:16px;font-size:14px;line-height:1.55;color:var(--ink2)}}
.tip b{{color:var(--ink);display:block;margin-bottom:4px;font-size:15px}}
.bar{{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:22px;position:sticky;top:0;padding:12px 0;background:linear-gradient(#000507ee,#000507cc);backdrop-filter:blur(8px);z-index:5}}
.bar button{{font:inherit;font-size:14px;font-weight:500;color:var(--ink2);background:rgba(255,255,255,.04);border:1px solid var(--line);border-radius:999px;padding:8px 16px;cursor:pointer}}
.bar button.on{{color:#00140f;background:var(--g1);border-color:var(--g1)}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:16px}}
@media(max-width:420px){{.grid{{grid-template-columns:1fr}}}}
.post{{background:var(--card);border:1px solid var(--line);border-radius:18px;overflow:hidden;display:flex;flex-direction:column}}
.media{{position:relative;aspect-ratio:16/9;background:#000}}
.media img,.media video{{width:100%;height:100%;object-fit:cover;display:block}}
.kind{{position:absolute;top:10px;left:10px;font-family:'Geist Mono',monospace;font-size:11px;letter-spacing:.12em;padding:4px 9px;border-radius:999px;background:rgba(0,0,0,.6);border:1px solid var(--line)}}
.body{{padding:16px;display:flex;flex-direction:column;gap:12px;flex:1}}
.row{{display:flex;align-items:center;justify-content:space-between;gap:8px}}
.day{{font-family:'Geist Mono',monospace;font-size:12px;letter-spacing:.16em;color:var(--ink2);text-transform:uppercase}}
.badge{{font-size:12px;font-weight:500;padding:3px 10px;border-radius:999px}}
.badge.live{{background:rgba(0,201,154,.14);color:var(--g1)}}
.badge.soon{{background:rgba(255,207,74,.12);color:var(--g4)}}
.badge.pin{{background:rgba(47,212,255,.12);color:var(--g2)}}
h3{{font-size:19px;letter-spacing:-.01em}}
.cap{{position:relative;background:#020b09;border:1px solid var(--line);border-radius:12px;padding:14px 14px 48px}}
.cap pre{{white-space:pre-wrap;font:14px/1.55 Geist,system-ui,sans-serif;color:#d6ebe4}}
.cap .lbl{{font-family:'Geist Mono',monospace;font-size:11px;letter-spacing:.14em;color:var(--ink2);text-transform:uppercase;margin-bottom:6px}}
.reply{{border-style:dashed}}
.copy{{position:absolute;right:10px;bottom:10px;font:inherit;font-size:13px;font-weight:600;color:#00140f;background:var(--g1);border:0;border-radius:8px;padding:7px 12px;cursor:pointer}}
.copy.ok{{background:var(--g3)}}
.foot{{margin-top:auto}}
.len{{font-family:'Geist Mono',monospace;font-size:12px;color:var(--ink2)}}
.dl{{font-size:13px;font-weight:500;color:var(--g1);text-decoration:none;border:1px solid rgba(0,201,154,.4);border-radius:8px;padding:6px 10px}}
footer{{margin-top:40px;color:var(--ink2);font-size:13px;line-height:1.6}}
</style></head><body><div class="wrap">
<header><img src="../tensora-logo.svg" alt=""><h1>Tensora <span class="grad">content kit</span></h1></header>
<p class="lead">20 posts ready for X: 7 images and 13 videos (1920×1080), each with its caption and a reply that links the GitHub repository. Post one per day, in order. Every caption is under 280 characters and only claims what is live today.</p>
<div class="tips">
  <div class="tip"><b>1. Post</b>Attach the image or video, paste the caption, post.</div>
  <div class="tip"><b>2. Reply</b>Open your post, tap Reply, paste the GitHub reply. Links in replies keep the main post's reach.</div>
  <div class="tip"><b>3. Timing</b>One post per day, around 20:00–23:00 WIB. Pin Day 1 to your profile.</div>
  <div class="tip"><b>Honesty</b>"Live" = works on entertensora.com today. "Launching soon" = built, waiting for provider keys.</div>
</div>
<div class="bar"><button class="on" data-f="all">All 20</button><button data-f="video">Videos</button><button data-f="image">Images</button></div>
<div class="grid">
{chr(10).join(cards)}
</div>
<footer>Files live in <code>brand/images/out</code> and <code>brand/video/social/out</code> of the repository. Sources: <code>brand/images/src</code>, <code>brand/video/social</code>. Music is synthesized for Tensora (no licensed tracks). Wallet logos © their owners, via web3icons (MIT).</footer>
</div>
<script>
document.querySelectorAll(".copy").forEach(b => b.onclick = async () => {{
  const t = b.dataset.text; let ok = false;
  try {{ await navigator.clipboard.writeText(t); ok = true; }} catch (e) {{
    const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select();
    try {{ ok = document.execCommand("copy"); }} catch (e2) {{}} ta.remove();
  }}
  const was = b.textContent; b.textContent = ok ? "Copied" : "Copy failed"; b.classList.toggle("ok", ok); setTimeout(() => {{ b.textContent = was; b.classList.remove("ok"); }}, 1400);
}});
document.querySelectorAll(".bar button").forEach(b => b.onclick = () => {{
  document.querySelectorAll(".bar button").forEach(x => x.classList.toggle("on", x === b));
  document.querySelectorAll(".post").forEach(p => p.style.display = b.dataset.f === "all" || p.dataset.kind === b.dataset.f ? "" : "none");
}});
</script></body></html>'''
open(os.path.join(os.path.dirname(__file__), "index.html"), "w").write(page)
print("posts", len(POSTS), "max caption", max(len(c) for *_, c in POSTS))
