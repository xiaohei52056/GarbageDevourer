const fs = require('fs');
const p = 'game/build/web-mobile/assets/main/index.js';
let s = fs.readFileSync(p, 'utf8');

const block = `          // 后墙：96px 车间墙，整面封住顶部
          g.fillColor = C(31, 36, 43);
          g.rect(this.sx(0), this.sy(96), W, 96);
          g.fill();
          g.fillColor = C(40, 46, 54);
          g.rect(this.sx(0), this.sy(96), W, 32);
          g.fill();
          // 墙裙
          g.fillColor = C(46, 53, 61);
          g.rect(this.sx(0), this.sy(96), W, 9);
          g.fill();
          g.fillColor = C(22, 26, 32);
          g.rect(this.sx(0), this.sy(87), W, 3);
          g.fill();
          // 墙脚投影
          g.fillColor = C(0, 0, 0, 66);
          g.rect(this.sx(0), this.sy(126), W, 30);
          g.fill();
          g.fillColor = C(0, 0, 0, 30);
          g.rect(this.sx(0), this.sy(162), W, 36);
          g.fill();

          // 墙前立式储罐：两台大件，压住场景尺度
          var tanks = [[468, 84], [1258, 72]];
          for (var ti = 0; ti < tanks.length; ti++) {
            var tx = tanks[ti][0], th = tanks[ti][1];
            g.fillColor = C(0, 0, 0, 62);
            g.roundRect(this.sx(tx + 5), this.sy(96), 96, th, 14);
            g.fill();
            g.fillColor = C(56, 65, 75);
            g.roundRect(this.sx(tx), this.sy(96), 96, th, 14);
            g.fill();
            g.fillColor = C(80, 91, 104);
            g.roundRect(this.sx(tx + 6), this.sy(96), 84, 13, 8);
            g.fill();
            g.fillColor = C(24, 29, 36);
            g.roundRect(this.sx(tx + 13), this.sy(82), 17, th - 28, 6);
            g.fill();
            g.fillColor = C(239, 198, 100, 205);
            g.rect(this.sx(tx + 15), this.sy(96 - th + 34), 13, 18);
            g.fill();
            g.fillColor = C(92, 104, 118, 140);
            g.rect(this.sx(tx), this.sy(96 - th / 2), 96, 5);
            g.fill();
            g.fillColor = C(252, 104, 61, 175);
            g.circle(this.sx(tx + 76), this.sy(70), 5);
            g.fill();
          }
          // 壁挂风机
          var fans = [860, 1650];
          for (var fi = 0; fi < fans.length; fi++) {
            var fx = fans[fi];
            g.fillColor = C(22, 26, 32);
            g.circle(this.sx(fx), this.sy(70), 30);
            g.fill();
            g.fillColor = C(72, 82, 95);
            g.circle(this.sx(fx), this.sy(70), 25);
            g.fill();
            g.fillColor = C(38, 44, 52);
            for (var kk = 0; kk < 4; kk++) {
              var ang = kk * 1.5708 + 0.4;
              g.roundRect(this.sx(fx + Math.cos(ang) * 11) - 8, this.sy(70 - Math.sin(ang) * 11) - 6, 16, 11, 4);
            }
            g.fill();
            g.fillColor = C(120, 134, 148, 190);
            g.circle(this.sx(fx), this.sy(70), 5);
            g.fill();
          }

          // 地沟：底部排水格栅
          g.fillColor = C(20, 24, 30);
          g.rect(this.sx(0), this.sy(L.h), W, 44);
          g.fill();
          g.fillColor = C(34, 40, 48);
          for (var gx = 6; gx < W; gx += 18) g.rect(this.sx(gx), this.sy(L.h - 4), 7, 34);
          g.fill();
          g.fillColor = C(239, 198, 100, 30);
          g.rect(this.sx(0), this.sy(L.h - 40), W, 3);
          g.fill();

`;
const a1 = s.indexOf('          // 后墙：整面封住顶部');
const a2 = s.indexOf('          // 地面氛围：靠墙压暗');
if (a1 < 0 || a2 < 0) { console.log('MISS', a1, a2); process.exit(1); }
s = s.slice(0, a1) + block + s.slice(a2);
s = s.split('this.sy(190), W, 90').join('this.sy(250), W, 88');
fs.writeFileSync(p, s);
console.log('OK');
