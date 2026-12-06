const fs = require('fs');
const p = 'game/build/web-mobile/assets/main/index.js';
let s = fs.readFileSync(p, 'utf8');
if (s.includes('// 左端装卸台')) { console.log('ALREADY'); process.exit(0); }

const anchor = `          for (var gx = 6; gx < W; gx += 18) g.rect(this.sx(gx), this.sy(L.h - 60), 7, 30);
          g.fill();`;
if (!s.includes(anchor)) { console.log('MISS'); process.exit(1); }

const block = `
          // 左端装卸台
          g.fillColor = C(0, 0, 0, 74);
          g.rect(this.sx(112), this.sy(L.h), 16, L.h - 96);
          g.fill();
          g.fillColor = C(45, 51, 59);
          g.rect(this.sx(0), this.sy(L.h), 114, L.h - 96);
          g.fill();
          g.fillColor = C(56, 63, 72);
          g.rect(this.sx(0), this.sy(L.h), 114, 18);
          g.fill();
          g.fillColor = C(104, 118, 132, 120);
          g.rect(this.sx(108), this.sy(L.h), 6, L.h - 96);
          g.fill();
          for (var hy2 = 130; hy2 < L.h - 90; hy2 += 52) {
            g.fillColor = Math.floor((hy2 - 130) / 52) % 2 === 0 ? C(239, 198, 100, 62) : C(18, 22, 28, 100);
            g.rect(this.sx(96), this.sy(hy2 + 26), 14, 26);
            g.fill();
          }
          var pals = [300, 430, 556];
          for (var pi = 0; pi < pals.length; pi++) {
            var py = pals[pi];
            g.fillColor = C(0, 0, 0, 60);
            g.roundRect(this.sx(20), this.sy(py + 10), 72, 32, 4);
            g.fill();
            g.fillColor = C(99, 80, 55);
            g.roundRect(this.sx(20), this.sy(py + 4), 72, 28, 4);
            g.fill();
            g.fillColor = C(74, 60, 42);
            for (var pk = 0; pk < 3; pk++) g.rect(this.sx(25), this.sy(py - 2 - pk * 8), 62, 4);
            g.fill();
          }
          var drums = [[34, 662], [78, 662]];
          for (var di = 0; di < drums.length; di++) {
            var dx = drums[di][0], dy = drums[di][1];
            g.fillColor = C(0, 0, 0, 70);
            g.circle(this.sx(dx + 4), this.sy(dy + 4), 19);
            g.fill();
            g.fillColor = C(58, 66, 76);
            g.circle(this.sx(dx), this.sy(dy), 19);
            g.fill();
            g.fillColor = C(88, 100, 114);
            g.circle(this.sx(dx), this.sy(dy), 12);
            g.fill();
            g.fillColor = C(252, 104, 61, 150);
            g.circle(this.sx(dx), this.sy(dy), 4);
            g.fill();
          }
`;
s = s.replace(anchor, anchor + block);
fs.writeFileSync(p, s);
console.log('OK');
