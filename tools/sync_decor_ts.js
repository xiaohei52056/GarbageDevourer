const fs=require('fs');
const p='game/assets/scripts/view/RendererV8.ts';
let s=fs.readFileSync(p,'utf8');
const reps=[
 ['const py = 24;','const py = 62;'],
 ['this.sy(30), 52, 26, 4)','this.sy(52), 52, 26, 4)'],
 ['this.sy(12 + k * 5)','this.sy(34 + k * 5)'],
 ['this.sy(44), 64, 8)','this.sy(86), 64, 8)'],
 ['this.sy(30));','this.sy(70));'],
 ['this.sy(L.h - 40));','this.sy(L.h - 40));'],
 ['C(255, 236, 196, 9)','C(255, 236, 196, 6)'],
 ['C(0, 0, 0, 20);\n      g.circle(this.sx(x), this.sy(y) - 3, 23);','C(0, 0, 0, 12);\n      g.circle(this.sx(x), this.sy(y) - 3, 23);'],
 ['C(0, 0, 0, 14);\n      g.circle(this.sx(x), this.sy(y), 22);','C(0, 0, 0, 9);\n      g.circle(this.sx(x), this.sy(y), 22);']
];
for(const [a,b] of reps){ if(!s.includes(a)) console.log('MISS:',a.replace(/\n/g,'\\n')); s=s.split(a).join(b); }
fs.writeFileSync(p,s,'utf8');
console.log('synced');
