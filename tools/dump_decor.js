const fs=require('fs');
const p='game/build/web-mobile/assets/main/index.js';
const s=fs.readFileSync(p,'utf8');
const i=s.indexOf('drawDecorStatic');
const j=s.indexOf('drawDecorDyn');
fs.writeFileSync('tools/_decor_dump.txt', s.slice(i-40, j+1200),'utf8');
console.log(i,j);
