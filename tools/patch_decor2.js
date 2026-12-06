const fs=require('fs');
const p='game/build/web-mobile/assets/main/index.js';
let s=fs.readFileSync(p,'utf8');
const reps=[
 ['this.sx(_x9 + 250), this.sy(40))','this.sx(_x9 + 210), this.sy(L.h - 40))'],
 ['this.sx(_x9 + 110), this.sy(40))','this.sx(_x9 + 90), this.sy(L.h - 40))']
];
for(const [a,b] of reps){ console.log(a, s.includes(a)); s=s.split(a).join(b); }
fs.writeFileSync(p,s,'utf8');
