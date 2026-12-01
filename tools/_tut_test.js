const fs = require("fs");
const p = "tools/port-test.js";
let s = fs.readFileSync(p, "utf8");
const rep = (a, b) => { if (!s.includes(a)) throw new Error("miss: " + a); s = s.replace(a, b); };

// 现有 116 条断言当年是按"分拣场"写的，现在它是第 2 关（index 1）
rep("  const w = new World(seed);", "  const w = new World(seed, 1);          // 分拣场（原第 1 关，现在是第 2 关）");
rep("  const w2 = new World(7);", "  const w2 = new World(7, 1);");
rep("  const a = new World(42);", "  const a = new World(42, 1);");
rep("  const b = new World(42);", "  const b = new World(42, 1);");

// 二号压缩机从 index 1 挪到 index 2
rep("  const w = new World(7, 1);\n  ok(w.levelIdx === 1 && w.L.id === 2, '构造时可直接指定第 2 关', { idx: w.levelIdx });",
    "  const w = new World(7, 2);\n  ok(w.levelIdx === 2 && w.L.id === 3, '构造时可直接指定第 3 关', { idx: w.levelIdx });");
rep("  const w = new World(11, 1);", "  const w = new World(11, 2);");
rep("  w.loadLevel(0, 7);\n  ok(w.levelIdx === 0 && w.L.w === 2400, 'loadLevel 切回第 1 关');\n  ok(w.gateHp === 3 && w.player.x === 320, '切关后闸门层数/出生点重置');",
    "  w.loadLevel(1, 7);\n  ok(w.levelIdx === 1 && w.L.w === 2400, 'loadLevel 切回第 2 关');\n  ok(w.gateHp === 3 && w.player.x === 320, '切关后闸门层数/出生点重置');");

// 新增教学关断言
const anchor = "// ---------------------------------------------------------------- 20. 事件流";
const add = `// ---------------------------------------------------------------- 29. 第 1 关：教学关
{
  const w = new World(7, 0);
  ok(w.levelIdx === 0 && w.L.id === 1, '第 1 关是教学关');
  ok(w.L.w === 2000 && w.L.h === 760, '教学关 2000×760');
  ok(w.gateHp === 1, '教学关闸门只有 1 层');
  ok(w.boss.maxHp === 190, '教学关 Boss 190 血（一块金属砖）');
  ok(w.items.length === 32, '教学关散料 32 件');
  ok(w.objProgress()[1] === 1, '教学关第 1 步只要 1 块砖');
  ok(w.objText(0).indexOf('1 块砖') >= 0, '教学关目标文案走关卡数据', { t: w.objText(0) });
  ok(w.objText(2).indexOf('闸门') >= 0, '教学关第 3 步文案', { t: w.objText(2) });

  w.items.length = 0;
  w.stats.bricks = 1;
  w.step(1 / 60);
  ok(w.level.phase === 1, '教学关：压出 1 块砖就完成第 1 步', { phase: w.level.phase });

  w.level.lock = true;
  w.stepFor(12);
  ok(w.minions.length === 0, '教学关锁场后也不刷小怪');

  w.damageBoss(190, w.boss.x, w.boss.y, '喂食');
  ok(w.boss.hp <= 0, '教学关一块金属砖打爆 Boss', { hp: w.boss.hp });
  ok(w.over === true && w.win === true, '教学关打完即通关');
}

`;
s = s.replace(anchor, add + anchor);
fs.writeFileSync(p, s, "utf8");
console.log("tests patched");
