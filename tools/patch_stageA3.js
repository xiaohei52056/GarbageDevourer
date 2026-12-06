const fs = require('fs');
const p = 'game/build/web-mobile/assets/main/index.js';
let s = fs.readFileSync(p, 'utf8');

// 1) 传送带：加护栏与两端滚筒
const beltAnchor = `    g.fill();

    // ---- 闸门门框`;
const beltAdd = `    g.fill();
    // 护栏 + 两端滚筒
    g.fillColor = C(116, 128, 142, 130);
    g.rect(this.sx(belX0), this.sy(belY + belH / 2), belX1 - belX0, 3);
    g.rect(this.sx(belX0), this.sy(belY - belH / 2 + 3), belX1 - belX0, 3);
    g.fill();
    g.fillColor = C(84, 95, 108);
    g.ellipse(this.sx(belX0 + 3), this.sy(belY), 11, belH / 2 + 4);
    g.ellipse(this.sx(belX1 - 3), this.sy(belY), 11, belH / 2 + 4);
    g.fill();
    g.fillColor = C(30, 35, 42);
    g.ellipse(this.sx(belX0 + 3), this.sy(belY), 4, belH / 2 - 8);
    g.ellipse(this.sx(belX1 - 3), this.sy(belY), 4, belH / 2 - 8);
    g.fill();

    // ---- 闸门门框`;
if (!s.includes(beltAnchor)) { console.log('BELT_MISS'); process.exit(1); }
if (!s.includes('// 护栏 + 两端滚筒')) s = s.replace(beltAnchor, beltAdd);

// 2) 压板：改成机台
const plateNew = `          // 压板：一台机器，而不是地上一块砖
          var pl = this.w.L.plate;
          g.fillColor = C(0, 0, 0, 70);
          g.roundRect(this.sx(pl.x - 10), this.sy(pl.y + pl.h + 16), pl.w + 20, pl.h + 26, 20);
          g.fill();
          g.fillColor = C(37, 43, 51);
          g.roundRect(this.sx(pl.x - 10), this.sy(pl.y + pl.h + 10), pl.w + 20, pl.h + 20, 20);
          g.fill();
          g.fillColor = C(62, 72, 84);
          g.roundRect(this.sx(pl.x - 10), this.sy(pl.y + pl.h + 10), pl.w + 20, 13, 6);
          g.fill();
          g.fillColor = w.plateOn ? C(52, 78, 46, 240) : C(40, 46, 52, 240);
          g.roundRect(this.sx(pl.x), this.sy(pl.y + pl.h), pl.w, pl.h, 14);
          g.fill();
          g.strokeColor = w.plateOn ? C(196, 255, 170, 70) : C(255, 255, 255, 20);
          g.lineWidth = 7;
          for (var hi2 = 0; hi2 < 7; hi2++) {
            var bx2 = pl.x + 10 + hi2 * 30;
            g.moveTo(this.sx(bx2), this.sy(pl.y + pl.h - 8));
            g.lineTo(this.sx(bx2 + 22), this.sy(pl.y + 8));
          }
          g.stroke();
          g.strokeColor = w.plateOn ? SK.green : C(120, 134, 148, 150);
          g.lineWidth = 3;
          g.roundRect(this.sx(pl.x), this.sy(pl.y + pl.h), pl.w, pl.h, 14);
          g.stroke();
          g.fillColor = C(150, 164, 178, 150);
          for (var bi = 0; bi < 4; bi++) {
            var bxx = bi % 2 === 0 ? pl.x - 4 : pl.x + pl.w + 4;
            var byy = bi < 2 ? pl.y - 4 : pl.y + pl.h + 4;
            g.circle(this.sx(bxx), this.sy(byy), 4);
          }
          g.fill();

`;
const p1 = s.indexOf('          // 压板：平涂台面');
const p2 = s.indexOf('          // 闸门：钢门按层留缺口');
if (p1 < 0 || p2 < 0) { console.log('PLATE_MISS', p1, p2); process.exit(1); }
s = s.slice(0, p1) + plateNew + s.slice(p2);

fs.writeFileSync(p, s);
console.log('OK');
