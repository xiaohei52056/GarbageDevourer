const fs=require('fs');
const p='game/build/web-mobile/assets/main/index.js';
let s=fs.readFileSync(p,'utf8');
const reps=[
 ['var py = 24;','var py = 62;'],
 ['this.sy(30), 52, 26, 4)','this.sy(52), 52, 26, 4)'],
 ['this.sy(12 + k * 5)','this.sy(34 + k * 5)'],
 ['this.sy(44), 64, 8)','this.sy(86), 64, 8)'],
 ['this.sy(_x9), this.sy(30))','this.sy(_x9), this.sy(70))'],
 ['this.sx(_x9 + 120), this.sy(30))','this.sx(_x9 + 120), this.sy(70))'],
 ['C(255, 236, 196, 9)','C(255, 236, 196, 6)'],
 ['g.circle(this.sx(_x4), this.sy(_y3) - 3, 23)','g.circle(this.sx(_x4), this.sy(_y3) - 3, 23)'],
 ['C(0, 0, 0, 20)','C(0, 0, 0, 12)'],
 ['C(0, 0, 0, 14)','C(0, 0, 0, 9)']
];
for(const [a,b] of reps){ if(!s.includes(a)) console.log('MISS',a); s=s.split(a).join(b); }
fs.writeFileSync(p,s,'utf8');
console.log('done');
