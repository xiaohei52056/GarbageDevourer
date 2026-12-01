const fs = require("fs");
const p = "game/assets/scripts/view/RendererV8.ts";
let s = fs.readFileSync(p, "utf8");
const rep = (a, b) => { if (!s.includes(a)) throw new Error("miss: " + a.slice(0, 60)); s = s.replace(a, b); };

rep(`      closed ? '闸门 ' + w.gateHp + '/3' : '闸门 · 开'`,
    `      closed ? '闸门 ' + w.gateHp + '/' + this.w.L.gate.hp : '闸门 · 开'`);

rep(`    this.label(0, 142, '单人 Demo　吞 → 压实 → 吐砖 → 喂爆', 20, C(140, 170, 186));`,
    `    this.label(0, 142, '单人 Demo　2 关：分拣场（教程）+ 二号压缩机', 20, C(140, 170, 186));`);

fs.writeFileSync(p, s, "utf8");
console.log("ok");
