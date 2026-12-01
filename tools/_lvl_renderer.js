const fs = require("fs");
const p = "game/assets/scripts/view/RendererV8.ts";
let s = fs.readFileSync(p, "utf8");
const repAll = (a, b) => { s = s.split(a).join(b); };

repAll("CFG.plate", "this.w.L.plate");
repAll("CFG.gate", "this.w.L.gate");
repAll("CFG.hall", "this.w.L.hall");
repAll("CFG.cols", "this.w.L.cols");
repAll("WORLD.w", "this.w.L.w");
repAll("WORLD.h", "this.w.L.h");

// 静态层：分区底色改成遍历关卡数据（原来写死三段）
s = s.replace(`    const g = this.gStatic;
    g.clear();
    g.fillColor = C(20, 24, 28); g.rect(this.sx(0), this.sy(this.w.L.h), this.w.L.w, this.w.L.h); g.fill();
    g.fillColor = C(21, 25, 29); g.rect(this.sx(0), this.sy(this.w.L.h), 880, this.w.L.h); g.fill();
    g.fillColor = C(25, 31, 36); g.rect(this.sx(880), this.sy(this.w.L.h), 642, this.w.L.h); g.fill();
    g.fillColor = C(30, 26, 23); g.rect(this.sx(1522), this.sy(this.w.L.h), this.w.L.w - 1522, this.w.L.h); g.fill();`,
`    const g = this.gStatic;
    const L2 = this.w.L;
    g.clear();
    g.fillColor = C(20, 24, 28); g.rect(this.sx(0), this.sy(L2.h), L2.w, L2.h); g.fill();
    for (const sc of L2.sectors) {
      g.fillColor = C(sc.c[0], sc.c[1], sc.c[2]);
      g.rect(this.sx(sc.x), this.sy(L2.h), sc.w, L2.h);
      g.fill();
    }`);

// 危险条纹从大厅门开始
s = s.replace(`    for (let x = 1560; x < this.w.L.w; x += 96) g.rect(this.sx(x), this.sy(10), 44, 10);`,
              `    for (let x = L2.hall.line; x < L2.w; x += 96) g.rect(this.sx(x), this.sy(10), 44, 10);`);

// 静态层可重建
s = s.replace(`  // ------------------------------------------------------------ 二、状态层（签名变了才画）`,
`  /** 换关后重建静态层（地面/网格/柱子都是按关卡画的） */
  rebuildStatic() {
    this.stateSig = '';
    this.drawStaticOnce();
  }

  // ------------------------------------------------------------ 二、状态层（签名变了才画）`);

fs.writeFileSync(p, s, "utf8");
console.log("renderer patched");
