const p=require('puppeteer-core');const path=require('path');
(async()=>{const b=await p.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:'new'});
const pg=await b.newPage();await pg.setViewport({width:1880,height:2420});
await pg.goto('file:///'+path.join(__dirname,'preview-var.html').replace(/\\/g,'/'),{waitUntil:'networkidle0'});await pg.evaluate(()=>document.fonts.ready);
for(let r=0;r<4;r++){await pg.screenshot({path:path.join(__dirname,`var-${r}.png`),clip:{x:0,y:8+r*604,width:1880,height:604}});}
await b.close();})();
