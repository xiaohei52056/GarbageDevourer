const fs=require('fs');
const p='game/build/web-mobile/assets/main/index.js';
let s=fs.readFileSync(p,'utf8');
const out=[];
function rep(a,b,cnt){ if(!s.includes(a)){out.push('MISS:'+a.slice(0,40));return;} s=s.split(a).join(b); }

// 1) 墙带内数值
rep('var py = 62;','var py = 20;');
rep('this.sy(52), 52, 26, 4)','this.sy(30), 52, 26, 4)');
rep('this.sy(34 + k * 5)','this.sy(14 + k * 5)');
rep('this.sy(86), 64, 8)','this.sy(44), 64, 8)');

// 2) 墙面分缝 + 高窗，追加到警示条循环之后
const anchor = `            g.rect(this.sx(_x10), this.sy(44), 64, 8);
            g.fill();
          }`;
if(!s.includes(anchor)) out.push('MISS_HAZARD'); else {
  const add = anchor + `

          // 墙面钢板分缝
          g.strokeColor = C(0, 0, 0, 55);
          g.lineWidth = 2;
          for (var _sx1 = 0; _sx1 < W; _sx1 += 120) {
            g.moveTo(this.sx(_sx1), this.sy(38));
            g.lineTo(this.sx(_sx1), this.sy(8));
          }
          g.stroke();

          // 高窗 + 地面光池
          for (var _wx = 260; _wx < W - 260; _wx += 720) {
            g.fillColor = C(26, 31, 38);
            g.roundRect(this.sx(_wx), this.sy(36), 132, 26, 4);
            g.fill();
            g.fillColor = C(255, 236, 196, 64);
            g.rect(this.sx(_wx + 4), this.sy(13), 124, 3);
            g.fill();
            g.fillColor = C(40, 47, 56);
            g.rect(this.sx(_wx + 64), this.sy(36), 4, 24);
            g.fill();
            g.fillColor = C(255, 236, 196, 9);
            g.ellipse(this.sx(_wx + 66), this.sy(120), 120, 40);
            g.fill();
          }`;
  s=s.replace(anchor, add);
}

// 3) 暗角：插入调用与函数
const hudHead = `        _proto.drawHud = function drawHud() {`;
if(!s.includes(hudHead)) out.push('MISS_HUD'); else {
  rep(`        _proto.drawHud = function drawHud() {`,`        _proto.drawVignette = function drawVignette(g) {
          for (var _i5 = 0; _i5 < 5; _i5++) {
            var t = 24 + _i5 * 26;
            g.fillColor = C(0, 0, 0, 20 - _i5 * 3);
            g.rect(-1334 / 2, -750 / 2, 1334, t);
            g.rect(-1334 / 2, -750 / 2 + 750 - t, 1334, t);
            g.rect(-1334 / 2, -750 / 2, t, 750);
            g.rect(-1334 / 2 + 1334 - t, -750 / 2, t, 750);
            g.fill();
          }
        };
        _proto.drawHud = function drawHud() {`);
  rep(`          if (this.titleMode) {
            this.drawTitle();
            return;
          }`,`          if (this.titleMode) {
            this.drawTitle();
            return;
          }
          this.drawVignette(g);`);
}
fs.writeFileSync(p,s,'utf8');
console.log('OK', out.join(' | ') || 'all-anchors-hit');
