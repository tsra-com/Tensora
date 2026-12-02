#!/usr/bin/env node
/* Renders every $TSRA video: frames (Playwright) + soundtrack (ffmpeg) + encode.
   Reads the contract address and network from brand/tsra-token.json.
   Usage: node render-all.js [name ...]      e.g. node render-all.js t2-live t7-anti-scam
   Output: brand/video/social/out/tsra/tensora-<name>-pc.mp4 */
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
let pw; try { pw = require("playwright"); } catch (e) { pw = require("/opt/node-tools/node_modules/playwright"); }
const HERE = __dirname, BRAND = path.resolve(HERE, "../../.."), OUT = path.resolve(HERE, "../out/tsra"), WORK = path.join(HERE, ".frames");
const token = JSON.parse(fs.readFileSync(path.join(BRAND, "tsra-token.json"), "utf8"));
// name: [bpm, chord (Hz), beat start, end-card start]
const VIDEOS = {
  "t1-sting":      [120, [146.83, 220.00, 293.66, 369.99], 0.1, 4.6],
  "t2-live":       [124, [164.81, 246.94, 329.63, 415.30], 0.1, 7.4],
  "t3-pay":        [112, [130.81, 196.00, 261.63, 329.63], 3.3, 9.4],
  "t4-burn":       [96,  [110.00, 164.81, 220.00, 261.63], 3.5, 12.4],
  "t5-perks":      [108, [174.61, 261.63, 349.23, 440.00], 3.5, 15.4],
  "t6-three-uses": [116, [155.56, 233.08, 311.13, 392.00], 3.3, 17.2],
  "t7-anti-scam":  [92,  [123.47, 185.00, 246.94, 293.66], 8.5, 21.2],
  "t8-explainer":  [104, [138.59, 207.65, 277.18, 349.23], 3.5, 25.2],
  "t9-roadmap":    [100, [146.83, 220.00, 293.66, 392.00], 3.5, 29.2],
  "t10-story":     [88,  [110.00, 164.81, 220.00, 277.18], 10.9, 36.4],
};
const pick = process.argv.slice(2), names = pick.length ? pick : Object.keys(VIDEOS);
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(WORK, { recursive: true });

function audio(name, D) {
  const [bpm, [f1, f2, f3, f4], s, B] = VIDEOS[name], P = 60 / bpm, e = B - .2, r0 = Math.max(s, B - 1.1);
  const m = `mod(max(0,t-${s}),${P})`;
  const parts = [
    `0.05*(sin(2*PI*${f1}*t)+sin(2*PI*${f2}*t)+0.7*sin(2*PI*${f3}*t)+0.5*sin(2*PI*${f4}*t)+0.3*sin(2*PI*${f1 * 2 + .6}*t))*(0.75+0.25*sin(2*PI*0.2*t))*min(1,t/1.2)`,
    `between(t,${s},${e})*0.5*sin(2*PI*(42+95*exp(-38*${m}))*${m})*exp(-10*${m})`,
    `between(t,${s + 2 * P},${e})*0.045*(random(0)*2-1)*exp(-45*mod(max(0,t-${s})+${P / 2},${P}))`,
    `0.2*pow(min(1,max(0,(t-${r0})/${B - r0})),2.2)*lt(t,${B})*(random(1)*2-1)`,
    `gte(t,${B})*0.9*sin(2*PI*(36+70*exp(-7*max(0,t-${B})))*max(0,t-${B}))*exp(-1.9*max(0,t-${B}))`,
    `gte(t,${B})*0.16*(random(2)*2-1)*exp(-9*max(0,t-${B}))`,
  ];
  const wav = path.join(WORK, name + ".wav");
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "lavfi", "-i", `aevalsrc=exprs='${parts.join("+")}':s=48000:d=${D}`,
    "-af", `lowpass=f=9000,highpass=f=28,aecho=0.8:0.6:110:0.16,afade=t=in:d=0.2,afade=t=out:st=${D - .8}:d=0.8,alimiter=limit=0.89`, "-ac", "2", wav]);
  return wav;
}

async function one(browser, name) {
  const dir = path.join(WORK, name); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const p = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const q = new URLSearchParams({ w: 1920, h: 1080, ca: token.ca || "__CA__", net: token.network || "__NETWORK__" });
  await p.goto("file://" + path.join(HERE, name + ".html") + "?" + q); await p.waitForTimeout(1500); await p.evaluate(() => document.fonts.ready);
  const D = await p.evaluate(() => window.DUR), n = Math.round(D * 30);
  for (let f = 0; f < n; f++) { await p.evaluate(t => render(t), f / 30); await p.screenshot({ path: `${dir}/f${String(f).padStart(4, "0")}.jpg`, type: "jpeg", quality: 93 }); }
  await p.close();
  const wav = audio(name, D), out = path.join(OUT, `tensora-${name}-pc.mp4`);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", "30", "-i", `${dir}/f%04d.jpg`, "-i", wav, "-c:v", "libx264", "-preset", "slow", "-crf", "19",
    "-pix_fmt", "yuv420p", "-profile:v", "high", "-movflags", "+faststart", "-c:a", "aac", "-b:a", "192k", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-shortest", out]);
  fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(wav, { force: true });
  console.log("done", name, D + "s", out);
}

(async () => {
  const browser = await pw.chromium.launch(), queue = [...names];
  await Promise.all([0, 1, 2].map(async () => { while (queue.length) await one(browser, queue.shift()); }));  // 3 at a time
  await browser.close();
})();
