const fs = require('fs');

const BLOCK = `          // 2.5D 本体：K 为斜俯视压缩比，H 为厚度
          var pr = p.r;
          var K = 0.62;
          var H = pr * 0.46;
          var flashing = p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0;
          var breath = 0.9 + 0.12 * Math.sin(this.time * 4.2);
          var openK = Math.min(1.5, breath + (p.magnetT > 0 ? 0.22 : 0) + (p.press.mat ? 0.1 : 0));

          // 吞噬范围（贴地椭圆）
          var sr = CFG.player.swallowR * (p.magnetT > 0 ? CFG.skills.magnet.swallowMul : 1);
          g.strokeColor = p.magnetT > 0 ? C(127, 216, 196, 150) : C(56, 217, 236, 50);
          g.lineWidth = 2;
          g.ellipse(x, y, sr, sr * K);
          g.stroke();

          // 接触阴影
          g.fillColor = C(0, 0, 0, 92);
          g.ellipse(x + 5, y - H * 0.28, pr * 1.06, pr * 0.40);
          g.fill();

          // 柱体侧壁：同宽椭圆逐层上推，硬边平涂
          g.fillColor = flashing ? C(238, 226, 226) : C(18, 23, 30);
          for (var si = 0; si <= 6; si++) {
            g.ellipse(x, y + (H * si) / 6, pr, pr * K);
          }
          g.fill();

          // 顶面
          g.fillColor = flashing ? C(255, 240, 240) : C(45, 57, 71);
          g.ellipse(x, y + H, pr, pr * K);
          g.fill();

          // 漏斗：三阶下沉凹面，越深越黑
          var ok = 0.94 + 0.06 * openK;
          var cx = x + Math.cos(p.facing) * pr * 0.13 * openK;
          var cy = y + H - Math.sin(p.facing) * pr * 0.13 * K * openK;
          g.fillColor = flashing ? C(250, 236, 236) : C(31, 40, 50);
          g.ellipse(cx, cy - 1.5, pr * 0.80 * ok, pr * 0.80 * ok * K);
          g.fill();
          g.fillColor = flashing ? C(244, 228, 228) : C(21, 27, 34);
          g.ellipse(cx, cy - 4.0, pr * 0.58 * ok, pr * 0.58 * ok * K);
          g.fill();
          g.fillColor = C(9, 11, 15);
          g.ellipse(cx, cy - 6.5, pr * 0.34 * ok, pr * 0.34 * ok * K);
          g.fill();
          g.fillColor = C(56, 217, 236, 84);
          g.ellipse(cx, cy - 6.5, pr * 0.15 * ok, pr * 0.15 * ok * K);
          g.fill();

          // 青色喙：贴在前方顶面边缘的月牙
          g.fillColor = flashing ? C(255, 255, 255) : SK.cyan;
          for (var mi = -12; mi <= 12; mi++) {
            var ma = p.facing + mi * 0.098;
            g.circle(x + Math.cos(ma) * pr * 0.88, y + H - Math.sin(ma) * pr * 0.88 * K, 4.6);
          }
          g.fill();

          // 胃袋进度环：绕柱体腰部的椭环
          var need = CFG.player.pressNeed;
          var rr = pr + 10;
          var rc = y + H * 0.5;
          g.fillColor = C(0, 0, 0, 96);
          for (var bi = 0; bi < 72; bi++) {
            var ba = (bi / 72) * Math.PI * 2;
            g.circle(x + Math.cos(ba) * rr, rc + Math.sin(ba) * rr * K, 1.5);
          }
          g.fill();
          var fillK = 0;
          for (var fi = 0; fi < MATS.length; fi++) {
            fillK += Math.min(1, p.belly[MATS[fi]] / need);
          }
          fillK /= MATS.length;
          if (fillK > 0.001) {
            g.fillColor = fillK >= 0.999 ? C(255, 214, 120, 245) : C(239, 198, 100, 200);
            var start = Math.PI / 2;
            var span = Math.PI * 2 * fillK;
            var n = Math.max(3, Math.round(span / 0.034));
            for (var j = 0; j <= n; j++) {
              var pa = start - (span * j) / n;
              g.circle(x + Math.cos(pa) * rr, rc + Math.sin(pa) * rr * K, 2.5);
            }
            g.fill();
          }

          `;

const files = [
  'game/build/web-mobile/assets/main/index.js',
  'game/assets/scripts/view/RendererV8.ts',
];

for (const f of files) {
  let src = fs.readFileSync(f, 'utf8');
  const re = /\/\/ 吞噬范围[\s\S]*?\/\/ 护盾/;
  if (!re.test(src)) { console.log('MISS start/end in ' + f); continue; }
  src = src.replace(re, BLOCK + '// 护盾');
  src = src.split('g.circle(x, y, p.r + 14);').join('g.ellipse(x, y + H * 0.5, p.r + 16, (p.r + 16) * K);');
  src = src.split('y + p.r + 16, 52').join('y + H + p.r * K + 14, 52');
  src = src.split('this.ly(p.y) - p.r - 34').join('this.ly(p.y) - p.r * K - H - 22');
  fs.writeFileSync(f, src, 'utf8');
  console.log('PATCHED ' + f);
}
