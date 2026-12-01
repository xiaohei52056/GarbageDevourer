const fs = require("fs");
const p = "game/assets/scripts/view/RendererV8.ts";
let s = fs.readFileSync(p, "utf8");
const rep = (a, b) => { if (!s.includes(a)) throw new Error("miss: " + a.slice(0, 70)); s = s.replace(a, b); };

rep(`  Boss, Brick, CFG, Flying, GameEvent, Item, MATS, MAT_NAME, Mat, Minion, Player, WORLD,
} from '../core/v8/Types';`,
`  Boss, Brick, CFG, Flying, GameEvent, Item, LEVELS, MATS, MAT_NAME, Mat, Minion, Player,
} from '../core/v8/Types';`);

rep(`    this.label(ox + 14, oy - 18, '目标 ' + (step + 1) + '/4', 15, C(53, 214, 232), 'l');`,
    `    this.label(ox + 14, oy - 18, '第 ' + (this.w.levelIdx + 1) + ' 关　目标 ' + (step + 1) + '/4', 15, C(53, 214, 232), 'l');`);

rep(`      this.label(0, -DH / 2 + 110, '按 R 重开　按 T 回标题', 20, C(53, 214, 232));`,
`      const hasNext = this.w.levelIdx + 1 < LEVELS.length;
      this.label(0, -DH / 2 + 110, win && hasNext ? '按 空格 进入下一关　R 重开　T 回标题'
        : '按 R 重开　按 T 回标题', 20, C(53, 214, 232));`);

fs.writeFileSync(p, s, "utf8");
console.log("ok");
