const fs = require('fs');
const p = 'D:/vibe coding/垃圾吞噬者/game/build/web-mobile/assets/main/index.js';
let s = fs.readFileSync(p, 'utf8');
const oldBlock = `          // 胃袋进度环：四段彩色弧，按各材质攒的比例点亮
          var need = CFG.player.pressNeed;
          for (var mi = 0; mi < MATS.length; mi++) {
            var mat = MATS[mi];
            var k = Math.min(1, p.belly[mat] / need);
            if (k <= 0) continue;
            g.fillColor = MAT_C[mat];
            var base = p.facing + 1.15 + mi * 0.95;
            var n = Math.max(1, Math.round(k * 6));
            for (var j = 0; j < n; j++) {
              var _a2 = base + j * 0.115;
              g.circle(x + Math.cos(_a2) * (p.r + 7), y - Math.sin(_a2) * (p.r + 7), 2.2);
            }
            g.fill();
          }`;
const newBlock = `          // 胃袋进度环：底轨 + 四段连续弧，按各材质攒的比例点亮
          var need = CFG.player.pressNeed;
          var rr = p.r + 9;
          g.fillColor = C(255, 255, 255, 24);
          for (var i0 = 0; i0 < 84; i0++) {
            var a0 = (i0 / 84) * Math.PI * 2;
            g.circle(x + Math.cos(a0) * rr, y - Math.sin(a0) * rr, 1.7);
          }
          g.fill();
          for (var mi = 0; mi < MATS.length; mi++) {
            var mat = MATS[mi];
            var k = Math.min(1, p.belly[mat] / need);
            if (k <= 0) continue;
            g.fillColor = MAT_C[mat];
            var base = p.facing + 1.0 + mi * 0.9;
            var span = 0.8 * k;
            var n = Math.max(2, Math.round(span / 0.038));
            for (var j = 0; j <= n; j++) {
              var _a2 = base + (span * j) / n;
              g.circle(x + Math.cos(_a2) * rr, y - Math.sin(_a2) * rr, 2.3);
            }
            g.fill();
          }`;
if (!s.includes(oldBlock)) { console.log('ANCHOR_MISS'); process.exit(1); }
s = s.replace(oldBlock, newBlock);
fs.writeFileSync(p, s, 'utf8');
console.log('PATCH_OK', s.length);
