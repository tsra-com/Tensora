#!/usr/bin/env python3
"""Render the "$TSRA burned" image (1920x1080) from live onchain numbers.
Usage: python3 brand/images/src/burn/render.py
Reads totalSupply and balanceOf(0x…dEaD) from Elysium, writes brand/images/out/tsra/11-burned.{png,jpg}."""
import json, os, re, subprocess, urllib.request, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
BRAND = os.path.abspath(os.path.join(HERE, "..", "..", ".."))
B3 = os.path.join(BRAND, "images", "src", "b3")
OUT = os.path.join(BRAND, "images", "out", "tsra")
CA = json.load(open(os.path.join(BRAND, "tsra-token.json")))["ca"]
RPC = "https://rpc.elysium.kinetiq.xyz"
DEAD = "000000000000000000000000000000000000dEaD"

def call(data):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "eth_call", "params": [{"to": CA, "data": data}, "latest"]}).encode()
    r = urllib.request.urlopen(urllib.request.Request(RPC, body, {"content-type": "application/json", "user-agent": "curl/8"}), timeout=20)
    return int(json.load(r)["result"], 16)

supply = call("0x18160ddd") / 1e18
dead = call("0x70a08231" + DEAD.lower().rjust(64, "0")) / 1e18
pct = dead / supply * 100
date = datetime.date.today().strftime("%b %-d, %Y")
print(f"supply {supply:,.0f} dead {dead:,.2f} pct {pct:.4f}")

# Reuse the batch-3 page shell (background, brand bar, fonts) so the image matches the rest of the kit.
src = open(os.path.join(B3, "render.py")).read()
HEAD = re.search(r"HEAD = '''(.*?)'''", src, re.S).group(1)
NFA = "Not financial advice. $TSRA is a utility token; no promise of value."

css = """
.hero{display:flex;align-items:center;gap:90px;margin-top:auto;margin-bottom:auto}
.l{flex:1}
.top{display:flex;align-items:center;gap:18px}
.fire{display:inline-flex;align-items:center;gap:10px;font-family:'Geist Mono',monospace;font-size:20px;letter-spacing:.16em;padding:8px 16px;border-radius:999px;border:1px solid rgba(255,138,92,.55);background:rgba(255,138,92,.1);color:#ff9a6b;text-transform:uppercase}
.fire i{width:10px;height:10px;border-radius:50%;background:currentColor;box-shadow:0 0 14px currentColor}
.pct{font-size:300px;font-weight:800;letter-spacing:-.06em;line-height:.9;margin-top:26px;font-variant-numeric:tabular-nums;
  background:linear-gradient(100deg,#ffd36b 0%,#ff8a5c 38%,#00c99a 78%,#2fd4ff 100%);-webkit-background-clip:text;background-clip:text;color:transparent;
  filter:drop-shadow(0 20px 60px rgba(255,120,80,.25))}
.lbl{font-size:92px;font-weight:750;letter-spacing:-.035em;line-height:1;margin-top:6px}
.lbl span{color:#ff9a6b}
.sub{font-size:28px;color:#a9bfb8;margin-top:26px;line-height:1.45;max-width:780px}
.r{width:640px;padding:40px 44px}
.k{font-family:'Geist Mono',monospace;font-size:19px;letter-spacing:.2em;color:#7fa69b}
.v{font-size:52px;font-weight:700;letter-spacing:-.03em;margin-top:8px;font-variant-numeric:tabular-nums}
.v small{font-size:24px;color:#93a8a2;font-weight:500}
.row+.row{margin-top:26px;padding-top:26px;border-top:1px solid rgba(140,255,215,.1)}
.meter{height:26px;border-radius:14px;background:rgba(255,255,255,.07);margin-top:16px;overflow:hidden;position:relative}
.meter i{position:absolute;left:0;top:0;bottom:0;border-radius:14px;background:linear-gradient(90deg,#ffd36b,#ff8a5c);box-shadow:0 0 24px rgba(255,138,92,.7)}
.addr{font-family:'Geist Mono',monospace;font-size:21px;color:#dfeee9;margin-top:10px;word-break:break-all;line-height:1.4}
"""
body = f"""
<div class="hero">
  <div class="l">
    <div class="top"><div class="kick">$TSRA · Onchain</div><span class="fire"><i></i>Burned</span></div>
    <div class="pct">{pct:.2f}%</div>
    <div class="lbl">of <span class="grad">$TSRA</span> <span>burned.</span></div>
    <div class="sub">Sent to the dead address, where no one holds the key. Gone for good, and anyone can check it onchain.</div>
  </div>
  <div class="box r">
    <div class="row"><div class="k">BURNED</div><div class="v">{dead:,.0f} <small>TSRA</small></div>
      <div class="meter"><i style="width:{max(pct, 1.2):.2f}%"></i></div></div>
    <div class="row"><div class="k">TOTAL SUPPLY</div><div class="v">{supply:,.0f} <small>TSRA</small></div></div>
    <div class="row"><div class="k">BURN ADDRESS</div><div class="addr">0x000000000000000000000000000000000000dEaD</div>
      <div class="k" style="margin-top:18px">OFFICIAL CONTRACT · ELYSIUM</div><div class="addr">{CA}</div></div>
    <div class="row"><div class="k">SNAPSHOT · {date.upper()}</div></div>
  </div>
</div>
"""
name = "11-burned"
h = (HEAD.replace("@@CSS@@", css).replace("@@BODY@@", body).replace("@@SEED@@", "71").replace("@@T@@", "3.1")
     .replace("@@DISC@@", f'<div class="disc">{NFA}</div>').replace("@@BB@@", "bottom:58px"))
# The shell's relative paths assume the b3 folder, so the page is written there.
open(os.path.join(B3, name + ".html"), "w").write(h)
subprocess.run(["node", os.path.join(BRAND, "images", "src", "tsra", "_shot.cjs"), B3, OUT, name], check=True)
from PIL import Image
Image.open(os.path.join(OUT, name + ".png")).convert("RGB").save(os.path.join(OUT, name + ".jpg"), quality=88, optimize=True)
print("ok", os.path.join(OUT, name + ".jpg"))
