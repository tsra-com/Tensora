import sys,os
HEAD='''<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&family=Geist+Mono:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="../../video/social/kit.css"><link rel="stylesheet" href="common.css">
<style>%s</style></head><body>
<div class="page">%s</div>
<div class="brandbar"><div class="lg"><span id="cb"></span>TENSORA</div><div class="site">ENTERTENSORA.COM</div></div>
<div id="vig"></div><div id="grain"></div>
<script src="../../video/social/kit.js"></script>
<script>setupBg(%d); drawBg(%s,{tide:.72}); document.getElementById("cb").outerHTML=CUBE; window.READY=1;</script>
</body></html>'''
def make(name, css, body, seed=5, t="2.6"):
    open(name+".html","w").write(HEAD%(css,body,seed,t))
