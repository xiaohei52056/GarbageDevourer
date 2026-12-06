const fs=require('fs');
const p='D:/vibe coding/垃圾吞噬者/game/build/web-mobile/assets/main/index.js';
let s=fs.readFileSync(p,'utf8');
const a=`          // 底厚：砖/料往下压 5px 的暗面，制造"有厚度"的错觉
          g.fillColor = C(0, 0, 0, 60);
          for (var _i = 0; _i < w.bricks.length; _i++) { var _br = w.bricks[_i]; g.roundRect(this.sx(_br.x) - _br.r, this.sy(_br.y) - _br.r * 0.72 + 5, _br.r * 2, _br.r * 1.44, 7); }
          for (var _j = 0; _j < w.items.length; _j++) {
            var _it = w.items[_j];
            var x = this.sx(_it.x), y = this.sy(_it.y) + 5, r = _it.r;`;
console.log(s.includes(a) ? 'FOUND_EXACT' : 'NEED_SEARCH');
const idx=s.indexOf('// 底厚');
console.log(idx);
console.log(s.slice(idx-10, idx+700));
