const fs=require('fs');

const body = `
    // ---- 场地规划：压板作业区黄色标线（地面标线，不挡路）
    const pl3 = this.w.L.plate;
    const mx0 = pl3.x - 24, mx1 = pl3.x + pl3.w + 24;
    const my0 = pl3.y + pl3.h + 24, my1 = pl3.y - 24;
    g.strokeColor = C(239, 198, 100, 64);
    g.lineWidth = 3;
    g.moveTo(this.sx(mx0), this.sy(my0));
    g.lineTo(this.sx(mx1), this.sy(my0));
    g.lineTo(this.sx(mx1), this.sy(my1));
    g.lineTo(this.sx(mx0), this.sy(my1));
    g.close();
    g.stroke();
    g.fillColor = C(239, 198, 100, 120);
    const cw = 14;
    g.rect(this.sx(mx0), this.sy(my0), cw, 4); g.rect(this.sx(mx0), this.sy(my0), 4, cw);
    g.rect(this.sx(mx1) - cw, this.sy(my0), cw, 4); g.rect(this.sx(mx1) - 4, this.sy(my0), 4, cw);
    g.rect(this.sx(mx0), this.sy(my1) - 4, cw, 4); g.rect(this.sx(mx0), this.sy(my1) - cw, 4, cw);
    g.rect(this.sx(mx1) - cw, this.sy(my1) - 4, cw, 4); g.rect(this.sx(mx1) - 4, this.sy(my1) - cw, 4, cw);
    g.fill();

    // ---- 进料传送带：从左侧延伸到压板，地面带 + 滚筒纹 + 金色流向箭头
    const belY = pl3.y + pl3.h * 0.55;
    const belH = 56;
    const belX1 = pl3.x - 30;
    const belX0 = 64;
    g.fillColor = C(0, 0, 0, 24);
    g.rect(this.sx(belX0), this.sy(belY + belH / 2 + 7), belX1 - belX0, belH);
    g.fill();
    g.fillColor = C(50, 57, 65, 205);
    g.rect(this.sx(belX0), this.sy(belY + belH / 2), belX1 - belX0, belH);
    g.fill();
    g.fillColor = C(96, 108, 122, 55);
    for (let bx = belX0 + 10; bx < belX1 - 10; bx += 30) g.rect(this.sx(bx), this.sy(belY + belH / 2 - 3), 6, belH - 6);
    g.fill();
    g.fillColor = C(239, 198, 100, 80);
    for (let bx = belX0 + 26; bx < belX1 - 34; bx += 118) {
      g.moveTo(this.sx(bx), this.sy(belY - 11));
      g.lineTo(this.sx(bx + 24), this.sy(belY));
      g.lineTo(this.sx(bx), this.sy(belY + 11));
      g.close();
    }
    g.fill();

    // ---- 闸门门框：两侧立柱 + 上横梁 + 金色安全条
    const bar3 = this.w.L.gate;
    g.fillColor = C(38, 45, 54);
    g.rect(this.sx(bar3.x - 22), this.sy(this.w.L.h), 22, this.w.L.h);
    g.rect(this.sx(bar3.x + bar3.w), this.sy(this.w.L.h), 22, this.w.L.h);
    g.fill();
    g.fillColor = C(102, 114, 128);
    g.rect(this.sx(bar3.x - 22), this.sy(this.w.L.h), 5, this.w.L.h);
    g.rect(this.sx(bar3.x + bar3.w + 17), this.sy(this.w.L.h), 5, this.w.L.h);
    g.fill();
    g.fillColor = C(52, 60, 70);
    g.rect(this.sx(bar3.x - 26), this.sy(104), bar3.w + 52, 34);
    g.fill();
    g.fillColor = C(239, 198, 100, 90);
    g.rect(this.sx(bar3.x - 20), this.sy(72), bar3.w + 40, 6);
    g.fill();

    // ---- 嵌墙设备：压缩机组（靠墙放，机体一半没入墙带）
    for (let mx = 520; mx < this.w.L.w - 420; mx += 940) {
      g.fillColor = C(0, 0, 0, 70);
      g.ellipse(this.sx(mx + 74), this.sy(160), 82, 16);
      g.fill();
      g.fillColor = C(46, 53, 62);
      g.roundRect(this.sx(mx), this.sy(152), 148, 108, 8);
      g.fill();
      g.fillColor = C(66, 75, 86);
      g.roundRect(this.sx(mx + 4), this.sy(150), 140, 26, 6);
      g.fill();
      g.fillColor = C(26, 31, 38);
      g.roundRect(this.sx(mx + 14), this.sy(126), 54, 40, 4);
      g.fill();
      g.fillColor = C(239, 198, 100, 200);
      g.circle(this.sx(mx + 100), this.sy(118), 9);
      g.fill();
      g.fillColor = C(252, 104, 61, 170);
      g.circle(this.sx(mx + 122), this.sy(118), 6);
      g.fill();
      g.fillColor = C(90, 102, 116, 70);
      for (let k = 0; k < 4; k++) g.rect(this.sx(mx + 18), this.sy(104 - k * 9), 46, 5);
      g.fill();
      g.fillColor = C(64, 73, 84);
      g.rect(this.sx(mx + 120), this.sy(44), 12, 66);
      g.fill();
    }
`;
const ln = body.replace(/const /g,'var ');

// TS: 追加到 drawDecorStatic 的高窗代码之后
const tsp='game/assets/scripts/view/RendererV8.ts';
let ts=fs.readFileSync(tsp,'utf8');
const tAnchor=`      g.fillColor = C(255, 236, 196, 9);
      g.ellipse(this.sx(x + 66), this.sy(120), 120, 40);
      g.fill();
    }
  }`;
if(!ts.includes(tAnchor)){ console.log('TS_ANCHOR_MISS'); process.exit(1); }
ts=ts.replace(tAnchor, tAnchor.replace('\n  }','') + body + '\n  }');
fs.writeFileSync(tsp,ts,'utf8');

// 产物补丁
const bp='game/build/web-mobile/assets/main/index.js';
let bs=fs.readFileSync(bp,'utf8');
const bAnchor=`            g.fillColor = C(255, 236, 196, 9);
            g.ellipse(this.sx(_wx + 66), this.sy(120), 120, 40);
            g.fill();
          }
        }`;
if(!bs.includes(bAnchor)){ console.log('BUNDLE_ANCHOR_MISS'); process.exit(1); }
bs=bs.replace(bAnchor, bAnchor.replace('\n        }','') + ln + '\n        }');
fs.writeFileSync(bp,bs,'utf8');
console.log('PATCHED');
