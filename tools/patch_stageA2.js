const fs = require('fs');
const p = 'game/build/web-mobile/assets/main/index.js';
let s = fs.readFileSync(p, 'utf8');

const pre = `          // 后墙：整面封住顶部，把场景变成"有墙的房间"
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
          g.rect(this.sx(0), this.sy(82), W, 26);
          g.fill();
          g.fillColor = C(0, 0, 0, 28);
          g.rect(this.sx(0), this.sy(112), W, 30);
          g.fill();

          // 地面氛围：靠墙压暗 + 暖光池 + 闸门侧冷调
          g.fillColor = C(0, 0, 0, 24);
          g.rect(this.sx(0), this.sy(190), W, 90);
          g.fill();
          g.fillColor = C(255, 236, 196, 8);
          for (var wx0 = 120; wx0 < W + 300; wx0 += 560) g.ellipse(this.sx(wx0), this.sy(238), 300, 132);
          g.fill();
          g.fillColor = C(255, 236, 196, 6);
          for (var wx1 = 400; wx1 < W + 300; wx1 += 620) g.ellipse(this.sx(wx1), this.sy(560), 260, 118);
          g.fill();
          g.fillColor = C(99, 168, 200, 7);
          g.ellipse(this.sx(L.gate.x - 130), this.sy(430), 220, 300);
          g.fill();

          // 地面分区斜纹
          g.strokeColor = C(255, 255, 255, 13);
          g.lineWidth = 2;
          for (var hx = -80; hx < W + 80; hx += 30) {
            g.moveTo(this.sx(hx), this.sy(700));
            g.lineTo(this.sx(hx + 54), this.sy(626));
          }
          g.stroke();

          // 闸门外侧：深色混凝土走廊
          var ox = L.gate.x + L.gate.w + 22;
          g.fillColor = C(17, 20, 25);
          g.rect(this.sx(ox), this.sy(L.h), W - ox, L.h);
          g.fill();
          g.fillColor = C(28, 33, 40);
          g.rect(this.sx(ox), this.sy(L.h), W - ox, 60);
          g.fill();
          g.fillColor = C(239, 198, 100, 26);
          for (var hy = 120; hy < L.h - 60; hy += 90) g.rect(this.sx(ox + 4), this.sy(hy + 10), W - ox - 8, 10);
          g.fill();
          g.fillColor = C(0, 0, 0, 90);
          g.rect(this.sx(ox), this.sy(L.h), 10, L.h);
          g.fill();

`;

const a1 = s.indexOf('          // 后墙：整面封住顶部');
const a2 = s.indexOf('          // 地面油渍（低对比');
if (a1 < 0 || a2 < 0) { console.log('PRE_ANCHOR_MISS', a1, a2); process.exit(1); }
s = s.slice(0, a1) + pre + s.slice(a2);

const comp = `    // ---- 嵌墙设备：压缩机组（一台大件，压住画面尺度）
    for (let mx = 520; mx < this.w.L.w - 420; mx += 940) {
      g.fillColor = C(0, 0, 0, 88);
      g.ellipse(this.sx(mx + 100), this.sy(206), 116, 22);
      g.fill();
      g.fillColor = C(0, 0, 0, 40);
      g.ellipse(this.sx(mx + 100), this.sy(226), 130, 18);
      g.fill();
      g.fillColor = C(34, 40, 47);
      g.roundRect(this.sx(mx + 6), this.sy(206), 188, 16, 5);
      g.fill();
      g.fillColor = C(50, 58, 68);
      g.roundRect(this.sx(mx), this.sy(196), 200, 150, 9);
      g.fill();
      g.fillColor = C(78, 89, 102);
      g.roundRect(this.sx(mx + 5), this.sy(194), 190, 30, 7);
      g.fill();
      g.fillColor = C(0, 0, 0, 46);
      g.roundRect(this.sx(mx + 168), this.sy(180), 32, 132, 7);
      g.fill();
      g.fillColor = C(28, 33, 40);
      g.roundRect(this.sx(mx + 18), this.sy(160), 78, 92, 5);
      g.fill();
      g.fillColor = C(62, 72, 84);
      for (let k = 0; k < 4; k++) g.rect(this.sx(mx + 26), this.sy(148 - k * 16), 62, 7);
      g.fill();
      g.fillColor = C(239, 198, 100, 210);
      g.circle(this.sx(mx + 128), this.sy(158), 11);
      g.fill();
      g.fillColor = C(252, 104, 61, 190);
      g.circle(this.sx(mx + 156), this.sy(158), 7);
      g.fill();
      g.fillColor = C(64, 73, 84);
      g.rect(this.sx(mx + 150), this.sy(120), 14, 78);
      g.fill();
      g.fillColor = C(96, 108, 122);
      g.rect(this.sx(mx + 146), this.sy(66), 22, 10);
      g.fill();
    }
`;
const c1 = s.indexOf('    // ---- 嵌墙设备：压缩机组');
const c2 = s.indexOf('\n\n        }\n', c1);
if (c1 < 0 || c2 < 0) { console.log('COMP_ANCHOR_MISS', c1, c2); process.exit(1); }
s = s.slice(0, c1) + comp + s.slice(c2 + 1);

fs.writeFileSync(p, s);
console.log('OK');
