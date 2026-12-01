const fs = require("fs");
let p = "game/assets/scripts/core/v8/Types.ts";
let s = fs.readFileSync(p, "utf8");
const a = `    field: { x0: 140, x1: 820, y0: 160, y1: 620, count: 32 },`;
if (!s.includes(a)) throw new Error("miss field");
s = s.replace(a, `    field: { x0: 140, x1: 820, y0: 160, y1: 620, count: 40 },   // 金属够做 3 块砖：1 块压板 + 2 块喂食，留容错`);
fs.writeFileSync(p, s, "utf8");

p = "tools/port-test.js";
s = fs.readFileSync(p, "utf8");
s = s.replace("ok(w.items.length === 32, '教学关散料 32 件');", "ok(w.items.length === 40, '教学关散料 40 件');");
fs.writeFileSync(p, s, "utf8");

p = "game/assets/scripts/Boot.ts";
s = fs.readFileSync(p, "utf8");
const b = `    this.started = true;
    if (this.renderer) this.renderer.titleMode = false;`;
if (!s.includes(b)) throw new Error("miss scen");
s = s.replace(b, b + `
    // hall/boss/over 这几个截图场景的坐标是按第 2 关（2400 宽）写的
    if (hash.indexOf('hall') >= 0 || hash.indexOf('boss') >= 0 || hash.indexOf('over') >= 0) {
      w.loadLevel(1, 7);
      if (this.renderer) this.renderer.rebuildStatic();
    }`);
fs.writeFileSync(p, s, "utf8");
console.log("ok");
