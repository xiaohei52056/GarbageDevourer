const fs = require("fs");
const p = "tools/port-test.js";
let s = fs.readFileSync(p, "utf8");
const anchor = "// ---------------------------------------------------------------- 20. 事件流";
if (!s.includes(anchor)) throw new Error("miss anchor");
const add = `// ---------------------------------------------------------------- 28. 第二关（关卡数据化）
{
  const w = new World(7, 1);
  ok(w.levelIdx === 1 && w.L.id === 2, '构造时可直接指定第 2 关', { idx: w.levelIdx });
  ok(w.L.w === 3000 && w.L.h === 760, '第 2 关世界 3000×760');
  ok(w.gateHp === 4, '第 2 关闸门 4 层');
  ok(w.player.x === 300 && w.player.y === 400, '第 2 关出生点 (300,400)');
  ok(w.items.length === 40, '第 2 关散料 40 件');
  ok(w.boss.maxHp === 950 && w.boss.hp === 950, '第 2 关 Boss 950 血');
  ok(w.boss.x === 2820 && w.boss.y === 400, '第 2 关 Boss 站位');
  w.items.length = 0;

  // 压板位置跟着关卡走：把砖直接放进压板矩形 → 闸门开
  const P = w.L.plate;
  w.bricks.push({ x: P.x + P.w / 2, y: P.y + P.h / 2, mat: 'metal', r: 22 });
  w.step(1 / 60);
  ok(w.plateOn === true, '第 2 关压板判定用关卡矩形');
  ok(w.gateClosed() === false, '压住后闸门开');

  // 切关：从第 2 关回到第 1 关，布局同步回退
  w.loadLevel(0, 7);
  ok(w.levelIdx === 0 && w.L.w === 2400, 'loadLevel 切回第 1 关');
  ok(w.gateHp === 3 && w.player.x === 320, '切关后闸门层数/出生点重置');
  ok(w.bricks.length === 0 && w.flying.length === 0, '切关清空砖');
}

{
  // 第 2 关跑 8 秒不炸、目标链能推进到第 2 步
  const w = new World(11, 1);
  const p = w.player;
  w.items.length = 0;
  w.setMove(0, -1);
  w.stepFor(0.5);
  w.setMove(0, 0);
  w.bricks.push({ x: w.L.plate.x + 40, y: w.L.plate.y + 40, mat: 'metal', r: 22 });
  w.stepFor(2.5);
  ok(w.level.phase >= 1, '第 2 关：压板压住后目标推进', { phase: w.level.phase });
  ok(p.x > 250 && p.y > 100 && p.y < w.L.h, '第 2 关：玩家在世界内', { x: p.x, y: p.y });
  w.setMove(1, 0);
  w.stepFor(4);
  ok(p.x < w.L.w && p.y < w.L.h, '第 2 关：向右冲 4 秒仍在界内');
  ok(Number.isFinite(p.x) && Number.isFinite(p.y), '第 2 关：坐标没有 NaN');
}

`;
s = s.replace(anchor, add + anchor);
fs.writeFileSync(p, s, "utf8");
console.log("tests added");
