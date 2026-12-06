// 1) 散料/成品砖改走精灵层（Graphics 只留投影）2) 精灵层压到 Dyn 之下
const fs = require('fs');
const P = 'game/assets/scripts/view/RendererV8.ts';
let s = fs.readFileSync(P, 'utf8');
const before = s;

// ---- 1. 加载砖的贴图
s = s.replace("const names: Mat[] = ['metal', 'plastic', 'paper', 'glass'];",
  "const names: Mat[] = ['metal', 'plastic', 'paper', 'glass', 'brick'];");

// ---- 2. 精灵层压到 Dyn 之下
s = s.replace("    its.setSiblingIndex(3);",
  "    its.setSiblingIndex(2);\n    this.gDyn.node.setSiblingIndex(3);");

// ---- 3. 有贴图时不再画 Graphics 本体（兜底仍在）
s = s.replace("  /** 把散料摆到贴图节点上",
`  /** 贴图就绪后，Graphics 只负责投影，本体交给精灵层 */
  private get artItems(): Item[] { return this.itemArtReady > 0 ? NO_ITEMS : this.w.items; }
  private get artBricks(): Brick[] { return this.itemArtReady > 0 ? NO_BRICKS : this.w.bricks; }

  /** 把散料摆到贴图节点上`);

// ---- 4. 重写 syncItemSprites：散料 + 成品砖共用精灵池
const oldSync = s.match(/  private syncItemSprites\(\) \{[\s\S]*?\n  \}\n/);
if (!oldSync) { console.log('SYNC_MISS'); process.exit(1); }
const newSync = `  private syncItemSprites() {
    const w = this.w;
    let i = 0;
    const put = (sf: SpriteFrame | undefined, wx: number, wy: number, rr: number, k: number) => {
      if (!sf || i >= this.itemSprites.length) return;
      const sp = this.itemSprites[i++];
      sp.spriteFrame = sf;
      const d = Math.round(rr * k);
      sp.node.getComponent(UITransform)!.setContentSize(d, d);
      sp.node.setPosition(this.sx(wx), this.sy(wy) - rr * 0.28 + d * 0.5, 0);
      sp.node.active = true;
    };
    if (this.itemArtReady > 0) {
      for (const it of w.items) put(this.itemFrames[it.mat], it.x, it.y, it.r, 2.1);
      for (const br of w.bricks) put(this.itemFrames[br.mat], br.x, br.y, br.r, 2.15);
    }
    for (; i < this.itemSprites.length; i++) {
      const sp = this.itemSprites[i];
      if (sp.node.active) sp.node.active = false;
    }
  }
`;
s = s.replace(oldSync[0], newSync);

// ---- 5. 绘制区：底厚 → 小怪 之间的本体绘制全部让位给精灵
const startMark = '// 底厚：砖/料往下压 4px 的暗面';
const endMark = '// ---- 小怪：身体';
const a = s.indexOf(startMark);
const b = s.indexOf(endMark);
if (a < 0 || b < 0 || b < a) { console.log('RANGE_MISS', a, b); process.exit(1); }
const mid = s.slice(a, b).split('w.bricks').join('this.artBricks').split('w.items').join('this.artItems');
s = s.slice(0, a) + mid + s.slice(b);

// ---- 6. 空数组常量
s = s.replace("const DW = 1334;", "const NO_ITEMS: Item[] = [];\nconst NO_BRICKS: Brick[] = [];\n\nconst DW = 1334;");

if (s === before) { console.log('NO_CHANGE'); process.exit(1); }
fs.writeFileSync(P, s, 'utf8');
console.log('PATCHED', s.length);
