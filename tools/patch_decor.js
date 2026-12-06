const fs=require('fs');
const p='game/build/web-mobile/assets/main/index.js';
let s=fs.readFileSync(p,'utf8');
const reps=[
 ['var y = 150 + i * 97 % 230;','var y = L.h - 200 - i * 97 % 230;'],
 ['var _y2 = 150 + _i3 * 97 % 230;','var _y2 = L.h - 200 - _i3 * 97 % 230;'],
 ['var _y3 = 96;','var _y3 = L.h - 96;'],
 ['this.sy(178)','this.sy(L.h - 178)'],
 ['var py = L.h - 22;','var py = 24;'],
 ['this.sy(L.h - 4), 52, 26, 4)','this.sy(30), 52, 26, 4)'],
 ['this.sy(L.h - 7 - k * 5)','this.sy(12 + k * 5)'],
 ['this.sy(_x9 + 250), this.sy(40))','this.sy(_x9 + 210), this.sy(L.h - 40))'],
 ['this.sy(_x9 + 110), this.sy(40))','this.sy(_x9 + 90), this.sy(L.h - 40))'],
 ['this.sy(L.h - 44), 64, 8)','this.sy(44), 64, 8)'],
 ['var wy = L.h - 12 + p * 62;','var wy = 26 - p * 62;'],
 ['this.sy(L.h - 60), 5 + k2 * 2.4','this.sy(60), 5 + k2 * 2.4'],
 ['C(255, 236, 196, 12)','C(255, 236, 196, 9)']
];
let miss=[];
for(const [a,b] of reps){ if(!s.includes(a)){miss.push(a);continue;} s=s.split(a).join(b); }
s=s.split('this.sy(L.h - 6))').join('this.sy(30))');
fs.writeFileSync(p,s,'utf8');
console.log('MISS',miss.length,miss.join(' | '));
