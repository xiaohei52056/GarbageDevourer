const fs=require('fs');
const p='D:/vibe coding/垃圾吞噬者/game/build/web-mobile/assets/main/index.js';
let s=fs.readFileSync(p,'utf8');
const i=s.indexOf('// 胃袋进度环');
if(i<0){console.log('NO_ANCHOR');process.exit(1);}
const win=s.slice(i,i+400);
const m=win.match(/g\.fillColor = C\(255, 255, 255, 20\);/);
if(!m){console.log('NO_LINE');process.exit(1);}
s=s.slice(0,i)+win.replace('g.fillColor = C(255, 255, 255, 20);','g.fillColor = C(0, 0, 0, 62);')+s.slice(i+400);
fs.writeFileSync(p,s,'utf8');
console.log('PATCH_OK');
