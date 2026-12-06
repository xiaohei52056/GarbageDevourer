const fs=require('fs');
const p='game/assets/scripts/view/RendererV8.ts';
let s=fs.readFileSync(p,'utf8');
const reps=[['const py = 62;','const py = 20;'],['this.sy(52), 52, 26, 4)','this.sy(30), 52, 26, 4)'],['this.sy(34 + k * 5)','this.sy(14 + k * 5)'],['this.sy(86), 64, 8)','this.sy(44), 64, 8)']];
for(const [a,b] of reps){ if(!s.includes(a)) console.log('MISS',a); s=s.split(a).join(b); }
fs.writeFileSync(p,s,'utf8');
console.log('ok');
