const fs = require("fs");
let p = "game/assets/scripts/core/v8/World.ts";
let s = fs.readFileSync(p, "utf8");
const rep = (a, b) => { if (!s.includes(a)) throw new Error("miss: " + a.slice(0, 60)); s = s.replace(a, b); };

rep(`      case 0: return [Math.min(this.stats.bricks, 2), 2];`,
    `      case 0: { const need = this.L.objBricks ?? 2; return [Math.min(this.stats.bricks, need), need]; }`);

rep(`    if (L.phase === 0) return this.stats.bricks >= 2;`,
    `    if (L.phase === 0) return this.stats.bricks >= (this.L.objBricks ?? 2);`);

rep(`  objDone(): boolean {`,
`  /** 本关第 i 步的目标文案（关卡没写就用全局 OBJ） */
  objText(i: number): string {
    const o = this.L.objectives;
    if (o && o[i]) return o[i];
    const k = Math.max(0, Math.min(OBJ.length - 1, i));
    return OBJ[k].txt;
  }

  objDone(): boolean {`);

rep(`      L.banner = '✓ ' + OBJ[L.phase - 1].txt + '　完成';
      this.emit({ type: 'toast', text: '下一个目标：' + OBJ[L.phase].txt });`,
`      L.banner = '✓ ' + this.objText(L.phase - 1) + '　完成';
      this.emit({ type: 'toast', text: '下一个目标：' + this.objText(L.phase) });`);

fs.writeFileSync(p, s, "utf8");

p = "game/assets/scripts/view/RendererV8.ts";
s = fs.readFileSync(p, "utf8");
const rep2 = (a, b) => { if (!s.includes(a)) throw new Error("miss: " + a.slice(0, 60)); s = s.replace(a, b); };
rep2(`    const obj = ['压出 2 块砖', '用砖压住压板，打开闸门', '穿过闸门，进入压缩机大厅', '打爆压缩机'][step];`,
     `    const obj = w.objText(step);`);
rep2(`    this.label(0, 142, '单人 Demo　2 关：分拣场（教程）+ 二号压缩机', 20, C(140, 170, 186));`,
     `    this.label(0, 142, '单人 Demo　3 关：前厅（教学）→ 分拣场 → 二号压缩机', 20, C(140, 170, 186));`);
fs.writeFileSync(p, s, "utf8");
console.log("ok");
