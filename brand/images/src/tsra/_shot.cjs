
const {chromium}=require('/opt/node-tools/node_modules/playwright');
const [,,dir,out,...names]=process.argv;
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1});
for(const n of names){await p.goto('file://'+dir+'/'+n+'.html?w=1920&h=1080');await p.waitForFunction(()=>window.READY===1);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(300);await p.screenshot({path:out+'/'+n+'.png'});}
await b.close();})();