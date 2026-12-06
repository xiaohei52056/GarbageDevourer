const fs = require('fs');
const p = 'D:/vibe coding/垃圾吞噬者/game/build/web-mobile/assets/main/index.js';
let s = fs.readFileSync(p, 'utf8');
const oldBlock = `          // 胃袋进度环：底轨 + 四段连续弧，按各材质攒的比例点亮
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
const newBlock = `          // 胃袋进度环：底轨 + 单条进度弧（满则变金色）
          var need = CFG.player.pressNeed;
          var rr = p.r + 9;
          g.fillColor = C(255, 255, 255, 22);
          for (var i0 = 0; i0 < 84; i0++) {
            var a0 = (i0 / 84) * Math.PI * 2;
            g.circle(x + Math.cos(a0) * rr, y - Math.sin(a0) * rr, 1.7);
          }
          g.fill();
          var fillK = 0;
          for (var m0 = 0; m0 < MATS.length; m0++) fillK += Math.min(1, p.belly[MATS[m0]] / need);
          fillK /= MATS.length;
          if (fillK > 0.001) {
            g.fillColor = fillK >= 0.999 ? SK.gold : SK.cyan;
            var startA = p.facing + 1.2;
            var spanA = Math.PI * 2 * fillK;
            var nA = Math.max(3, Math.round(spanA / 0.036));
            for (var j = 0; j <= nA; j++) {
              var _a2 = startA + (spanA * j) / nA;
              g.circle(x + Math.cos(_a2) * rr, y - Math.sin(_a2) * rr, 2.4);
            }
            g.fill();
          }`;
if (!s.includes(oldBlock)) { console.log('ANCHOR_MISS'); process.exit(1); }
s = s.replace(oldBlock, newBlock);
fs.writeFileSync(p, s, 'utf8');
console.log('PATCH_OK');
