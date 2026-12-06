const fs = require('fs');
const p = 'game/build/web-mobile/assets/main/index.js';
let s = fs.readFileSync(p, 'utf8');
const anchor = `        _proto.drawDecorStatic = function drawDecorStatic(g) {
          var L = this.w.L;
          var W = L.w;
`;
if (!s.includes(anchor)) { console.log('ANCHOR_MISS'); process.exit(1); }
if (s.includes('// 后墙：整面封住顶部')) { console.log('ALREADY'); process.exit(0); }
const block = `
          // 后墙：整面封住顶部，把场景变成"有墙的房间"
          g.fillColor = C(31, 36, 43);
          g.rect(this.sx(0), this.sy(56), W, 56);
          g.fill();
          g.fillColor = C(40, 46, 54);
          g.rect(this.sx(0), this.sy(56), W, 22);
          g.fill();
          // 墙裙
          g.fillColor = C(46, 53, 61);
          g.rect(this.sx(0), this.sy(56), W, 7);
          g.fill();
          g.fillColor = C(24, 28, 34);
          g.rect(this.sx(0), this.sy(49), W, 3);
          g.fill();
          // 墙脚投影
          g.fillColor = C(0, 0, 0, 62);
          g.rect(this.sx(0), this.sy(-14), W, 14);
          g.fill();
          g.fillColor = C(0, 0, 0, 30);
          g.rect(this.sx(0), this.sy(-26), W, 12);
          g.fill();
`;
s = s.replace(anchor, anchor + block);
fs.writeFileSync(p, s);
console.log('OK');
