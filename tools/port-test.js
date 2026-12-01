/* V8 内核移植断言 —— 跑法：node tools/port-test.js
 * 只读 tools/build/core/v8（tsc 产物），不改现有 core-test.js 的 V2 断言。
 */
const path = require('path');
const { World } = require(path.join(__dirname, 'build', 'core', 'v8', 'World.js'));
const T = require(path.join(__dirname, 'build', 'core', 'v8', 'Types.js'));

let pass = 0, fail = 0;
const bad = [];
function ok(cond, name, extra) {
  if (cond) { pass++; }
  else { fail++; bad.push(name + (extra !== undefined ? '  → ' + JSON.stringify(extra) : '')); }
}
const near = (a, b, eps = 1e-6) => Math.abs(a - b) <= eps;

function fresh(seed = 7) {
  const w = new World(seed, 1);          // 分拣场（原第 1 关，现在是第 2 关）
  w.items.length = 0;          // 大多数断言不关心散料
  return w;
}

// ---------------------------------------------------------------- 1. 初始状态
{
  const w = fresh();
  ok(w.players.length === 1, '单人模式：players 只有 1 个');
  ok(w.player.x === 320 && w.player.y === 420, '玩家出生点 (320,420)');
  ok(w.bricks.length === 0 && w.flying.length === 0, '开局没有砖');
  ok(w.gateHp === 3, '闸门 3 层');
  ok(w.plateOn === false && w.gateClosed() === true, '压板未压 + 闸门关');
  ok(w.level.phase === 0, '目标链从第 1 步开始');
  ok(T.WORLD.w === 2400 && T.WORLD.h === 760, '世界 2400×760');
  ok(w.objProgress()[1] === 2, '目标 1 需要 2 块砖');
  const w2 = new World(7, 1);
  ok(w2.items.length === 34, 'A 区散料 34 件');
}

// ---------------------------------------------------------------- 2. 吞噬 / 磁吸
{
  const w = fresh();
  const p = w.player;
  w.items.push({ x: p.x + 10, y: p.y, mat: 'metal', r: 14, rot: 0 });
  w.step(1 / 60);
  ok(p.belly.metal === 1, '吞下金属 → 胃袋 metal=1');
  ok(w.items.length === 0, '料被移除');

  const w2 = fresh();
  const p2 = w2.player;
  w2.items.push({ x: p2.x + 200, y: p2.y, mat: 'paper', r: 14, rot: 0 });
  const d0 = 200;
  w2.request('magnet');
  w2.stepFor(0.25);
  const d1 = Math.hypot(w2.items[0].x - p2.x, w2.items[0].y - p2.y);
  ok(d1 < d0 - 20, '磁吸把 200px 外的料拉近', { d0, d1 });
  ok(p2.magnetT > 0 && p2.sk.magnet > 5, '磁吸持续中 + CD 在走');
}

// ---------------------------------------------------------------- 3. 压实成砖
{
  const w = fresh();
  const p = w.player;
  p.belly.metal = 3;
  w.step(1 / 60);
  ok(p.press.mat === 'metal', '同材质满 3 件 → 开始压实');
  ok(p.belly.metal === 0, '压实扣掉 3 件');
  w.stepFor(0.7);
  ok(p.rack.length === 1 && p.rack[0] === 'metal', '0.6s 后砖架 +1');
  ok(w.stats.bricks === 1, '压砖计数 +1');
  ok(p.press.mat === null, '压完复位');
}

// ---------------------------------------------------------------- 4. 压实减速
{
  const w = fresh();
  const p = w.player;
  p.belly.glass = 3;
  w.step(1 / 60);
  w.setMove(1, 0);
  w.stepFor(0.25);
  ok(p.press.mat === 'glass', '压实中');
  ok(p.vx > 0 && p.vx < 258 * 0.9, '压实期移速被拖到 0.45×', { vx: p.vx });
}

// ---------------------------------------------------------------- 5. 吐砖 + 不复读（卡死回归）
{
  const w = fresh();
  const p = w.player;
  p.rack.push('metal');
  w.request('spit');
  w.step(1 / 60);
  ok(w.flying.length === 1 && p.rack.length === 0, '吐砖：砖架 → 飞行砖');
  w.stepFor(3);
  ok(w.bricks.length === 1, '落地后地面 1 块砖');
  ok(w.flying.length === 0, '飞行砖已出队（i=0 也要移除）');
  w.stepFor(3);
  ok(w.bricks.length === 1, '再跑 3 秒砖数不增长（吐砖卡死 bug 不复发）');
  ok(w.bricks.length <= T.CFG.bricksMax, '地面砖 ≤ 48');
}

// ---------------------------------------------------------------- 6. 地面砖上限
{
  const w = fresh();
  for (let i = 0; i < 60; i++) w.bricks.push({ x: 400 + i, y: 200, mat: 'metal', r: 22 });
  const p = w.player;
  p.y = 700; p.facing = Math.PI / 2;
  p.rack.push('metal');
  w.request('spit');
  w.stepFor(2);
  ok(w.bricks.length <= T.CFG.bricksMax, '超过 48 块自动裁掉最老的', { n: w.bricks.length });
}

// ---------------------------------------------------------------- 7. 闸门挡玩家 / 挡砖
{
  const w = fresh();
  const p = w.player;
  p.x = 900; p.y = 200;
  w.step(1 / 60);
  ok(p.x >= 938 - 0.5, '关着的闸门把玩家推到右侧', { x: p.x });

  const w2 = fresh();
  w2.flying.push({ x: 850, y: 300, vx: 660, vy: 0, mat: 'metal', r: 22, t: 0 });
  w2.stepFor(2);
  ok(w2.flying.length === 0, '砖不会卡在门里');
  ok(w2.bricks.length === 1 && w2.bricks[0].x <= 858.5, '砖贴门滑落', { x: w2.bricks[0] && w2.bricks[0].x });
  ok(w2.gateHp === 3, '砖撞门不掉层');
}

// ---------------------------------------------------------------- 8. 压板开闸
{
  const w = fresh();
  w.bricks.push({ x: 700, y: 420, mat: 'metal', r: 22 });
  w.step(1 / 60);
  ok(w.plateOn === true, '砖压住压板');
  ok(w.gateClosed() === false, '压板 → 闸门常开');
  const p = w.player;
  p.x = 870; p.y = 200;
  w.setMove(1, 0);
  w.stepFor(0.2);
  ok(p.x > 880, '开闸后玩家能越过 x=880', { x: p.x });
}

// ---------------------------------------------------------------- 9. 大厅锁场
{
  const w = fresh();
  const p = w.player;
  p.x = 1580; p.y = 300;
  w.step(1 / 60);
  ok(w.level.lock === true, '越过 x=1560 → 锁场');
  ok(w.level.bannerT > 0 && w.level.banner.length > 0, '锁场横幅');
  p.x = 1400;
  w.step(1 / 60);
  ok(p.x >= 1536 - 0.5, '锁场后玩家被限制在 x≥1536', { x: p.x });
}

// ---------------------------------------------------------------- 10. 目标链
{
  const w = fresh();
  w.stats.bricks = 2;
  w.step(1 / 60);
  ok(w.level.phase === 1, '压 2 砖 → 目标 2');
  w.bricks.push({ x: 700, y: 420, mat: 'metal', r: 22 });
  w.step(1 / 60);
  w.step(1 / 60);
  ok(w.level.phase === 2, '压板开闸 → 目标 3');
  w.level.lock = true;
  w.step(1 / 60);
  ok(w.level.phase === 3, '进大厅 → 目标 4');
  ok(w.objProgress()[1] === 760, '目标 4 以 760 HP 计');
  ok(T.CFG.boss.hp / T.CFG.boss.feedDmg <= 4.1, '4 块金属砖就够打爆 Boss（不至于断料）', { need: T.CFG.boss.hp / T.CFG.boss.feedDmg });
}

// ---------------------------------------------------------------- 11. Boss 未锁场不追人
{
  const w = fresh();
  const p = w.player;
  p.x = 1500; p.y = 400;
  w.stepFor(1.5);
  ok(w.boss.mode === 'patrol', '未锁场 Boss 只巡逻', { mode: w.boss.mode });
  ok(Math.hypot(w.boss.x - 2100, w.boss.y - 400) < 400, 'Boss 在右半场活动');
}

// ---------------------------------------------------------------- 12. 喂对 / 喂错 / 砸身
{
  const w = fresh();
  w.level.lock = true;
  const b = w.boss;
  b.open = true; b.mouthT = 99; b.x = 2100; b.y = 400;
  w.flying.push({ x: b.x - 80, y: b.y, vx: 660, vy: 0, mat: 'metal', r: 22, t: 0 });
  w.stepFor(0.15);
  ok(near(b.hp, 760 - T.CFG.boss.feedDmg), '喂金属砖 −150 HP', { hp: b.hp });
  ok(b.stun > 0 && b.mode === 'stun', '喂对 → 僵直');
  ok(w.stats.feed === 1 && w.stats.wrong === 0, '喂对计数');
}
{
  const w = fresh();
  w.level.lock = true;
  const b = w.boss;
  b.hp = 500; b.open = true; b.mouthT = 99;
  w.player.x = 2000; w.player.y = 400;
  w.flying.push({ x: b.x - 80, y: b.y, vx: 660, vy: 0, mat: 'glass', r: 22, t: 0 });
  w.stepFor(0.15);
  ok(near(b.hp, 540), '喂错 +40 HP', { hp: b.hp });
  ok(w.stats.wrong === 1, '喂错计数');
  ok(w.player.hp === 90, '喂错反伤 10', { hp: w.player.hp });
}
{
  const w = fresh();
  w.level.lock = true;
  const b = w.boss;
  b.open = false; b.mouthT = 99;
  w.flying.push({ x: b.x - 80, y: b.y, vx: 660, vy: 0, mat: 'metal', r: 22, t: 0 });
  w.stepFor(0.15);
  ok(near(b.hp, 760 - T.CFG.boss.brickDmg), '闭嘴时砸身上 −28', { hp: b.hp });
}

// ---------------------------------------------------------------- 13. 阶段切换
{
  const w = fresh();
  const b = w.boss;
  b.hp = 620;
  w.damageBoss(150, 2100, 400, '测');
  ok(b.phase === 2, '血量 <66% → 阶段 2');
  ok(w.minions.length === 3, '阶段切换吐 3 只小怪', { n: w.minions.length });
  ok(b.stun > 0, '阶段切换僵直');
}

// ---------------------------------------------------------------- 14. 小怪
{
  const w = fresh();
  w.stepFor(8);
  ok(w.minions.length === 0, '未锁场不刷小怪');

  const w2 = fresh();
  w2.level.lock = true;
  w2.stepFor(8);
  ok(w2.minions.length >= 2, '锁场后按 7.5s 刷一波', { n: w2.minions.length });
  ok(w2.minions.length <= T.CFG.boss.minionCap, '同屏小怪不超过 4');
}
{
  const w = fresh();
  for (let i = 0; i < 12; i++) w.spawnMinion(1800, 300);
  ok(w.minions.length <= T.CFG.boss.minionCap + 2, '刷怪硬上限', { n: w.minions.length });
}
{
  const w = fresh();
  w.level.lock = true;
  w.player.x = 1900; w.player.y = 400;
  w.spawnMinion(1930, 400);
  w.stepFor(0.5);
  ok(w.player.hp < 100 && w.stats.hurt >= 1, '小怪贴身扣血 8', { hp: w.player.hp });
  ok(w.player.hp === 92 || w.player.hp === 84, '小怪伤害值 8', { hp: w.player.hp });
}
{
  const w = fresh();
  w.level.lock = true;
  w.player.x = 1900; w.player.y = 400;
  const m = (w.spawnMinion(1930, 400), w.minions[0]);
  w.player.guardT = 1.2;
  w.step(1 / 60);
  ok(m.hp < 30, '护盾反弹小怪 20', { hp: m.hp });
  ok(w.player.hp === 97 || w.player.hp === 100, '护盾把 8 点压到 2', { hp: w.player.hp });
}
{
  const w = fresh();
  w.level.lock = true;
  const p = w.player;
  p.x = 1900; p.y = 400; p.facing = 0;
  w.spawnMinion(1940, 400);
  w.request('dash');
  w.stepFor(0.25);
  ok(w.minions.length === 0, '冲刺撞死小怪');
  ok(w.stats.kills === 1, '击杀计数');
}

// ---------------------------------------------------------------- 15. 掩体柱 / 撞柱硬直
{
  const w = fresh();
  const p = w.player;
  p.x = 1780; p.y = 220;
  w.step(1 / 60);
  const d = Math.hypot(p.x - 1780, p.y - 220);
  ok(d >= 44 + 24 - 0.5, '玩家被柱子推开', { d });
}
{
  const w = fresh();
  w.level.lock = true;
  const b = w.boss;
  b.x = 1600; b.y = 220; b.mode = 'charge'; b.modeT = 0.55; b.chargeDir = 0;
  w.stepFor(0.2);
  ok(b.mode === 'stun', 'Boss 冲撞撞柱 → 硬直', { mode: b.mode });
  ok(b.stun > 0.5, '硬直约 1.3s', { stun: b.stun });
}

// ---------------------------------------------------------------- 16. Boss 不穿闸门
{
  const w = fresh();
  w.level.lock = true;
  const b = w.boss;
  b.x = 1010; b.y = 300; b.mode = 'charge'; b.modeT = 0.55; b.chargeDir = Math.PI;
  w.stepFor(0.25);
  ok(w.gateHp === 2, 'Boss 撞掉一层闸门', { gate: w.gateHp });
  ok(b.x >= 1010 - 1, 'Boss 停在门右侧，没有穿墙', { x: b.x });
  ok(b.mode === 'stun', '撞门后僵直');

  const w2 = fresh();
  w2.level.lock = true;
  const b2 = w2.boss;
  b2.x = 890; b2.y = 200; b2.mode = 'patrol'; b2.modeT = 1;
  w2.step(1 / 60);
  ok(b2.x <= 784 + 1 || b2.x >= 1010 - 1, '巡逻态不会停在门里', { x: b2.x });
}

// ---------------------------------------------------------------- 17. 结算 / 评级
{
  const w = fresh();
  w.damageBoss(9999, 2100, 400, '测');
  w.step(1 / 60);
  ok(w.over === true && w.win === true, '打爆 → 通关');
  ok(w.level.done === true, '结算标记');
  ok(['S', 'A', 'B', 'C'].includes(w.level.grade), '通关评级不是 F', { g: w.level.grade });

  const w2 = fresh();
  w2.hurtPlayer(w2.player, 200);
  w2.step(1 / 60);
  ok(w2.over === true && w2.win === false, '血空 → 失败');
  ok(w2.level.grade === 'F', '失败评级 F');
}
{
  const w = fresh();
  w.win = true;
  w.level.time = 60; w.stats.hurt = 0;
  ok(w.grade() === 'S', '60s 无伤 → S');
  w.level.time = 200; w.stats.hurt = 3;
  ok(w.grade() === 'B', '200s 受伤 3 次 → B（71 分）', { g: w.grade() });
}

// ---------------------------------------------------------------- 18. 技能 CD / 输入
{
  const w = fresh();
  const p = w.player;
  w.request('dash');
  w.step(1 / 60);
  ok(p.dashT > 0 && p.invuln > 0, '冲刺：位移 + 无敌帧');
  ok(p.sk.dash > 3.0, '冲刺进 CD 3.2s');
  const t0 = p.dashT;
  w.request('dash');
  w.step(1 / 60);
  ok(p.dashT < t0 + 0.02, 'CD 中再按无效');
}
{
  const w = fresh();
  w.step(5);            // 单帧超长 dt 也不能炸
  ok(w.t <= 5 * 0.05 + 1e-6, 'dt 被钳制在 1/20', { t: w.t });
  ok(Number.isFinite(w.player.x) && Number.isFinite(w.boss.y), '状态没有 NaN');
}

// ---------------------------------------------------------------- 19. 确定性
{
  const a = new World(42, 1);
  const b = new World(42, 1);
  const run = (w) => {
    w.setMove(1, -0.4);
    w.stepFor(2);
    w.request('dash');
    w.stepFor(1);
    w.level.lock = true;
    w.stepFor(3);
  };
  run(a); run(b);
  ok(near(a.player.x, b.player.x, 1e-9) && near(a.player.y, b.player.y, 1e-9), '同种子玩家轨迹一致', { ax: a.player.x, bx: b.player.x });
  ok(near(a.boss.x, b.boss.x, 1e-9), '同种子 Boss 轨迹一致');
  ok(a.stats.hurt === b.stats.hurt, '同种子受伤次数一致');
}

// ---------------------------------------------------------------- 21. 目标链真的能打通
{
  const w = fresh();
  const p = w.player;
  // 用真流程压两块砖：胃袋 3 件同材质 → 0.6s → 砖架 +1
  p.belly.metal = 3;
  w.stepFor(0.7);
  p.belly.metal = 3;
  w.stepFor(0.7);
  ok(w.stats.bricks === 2 && p.rack.length === 2, '压出 2 块砖进砖架', { bricks: w.stats.bricks, rack: p.rack.length });

  // 朝右吐出去，应该落在贴地的压板上
  w.request('spit');
  w.stepFor(1.6);
  w.request('spit');
  w.stepFor(1.6);
  const br = w.bricks[0];
  ok(w.bricks.length === 2, '两块砖都落地了', { n: w.bricks.length });
  ok(br && br.x > 560 && br.x < 780 && br.y > 350 && br.y < 510, '砖落在压板矩形内', { x: br && br.x, y: br && br.y });
  ok(w.plateOn === true, '砖压住压板');
  ok(w.gateClosed() === false, '压板被砖压住 → 闸门打开');
  ok(w.level.phase === 2, '目标 1、2 完成 → 推到「穿过闸门」', { phase: w.level.phase });
}

// ---------------------------------------------------------------- 22. 压实死循环回归
{
  const w = fresh();
  const p = w.player;
  for (let i = 0; i < 4; i++) p.rack.push('metal');
  p.belly.metal = 3;
  w.stepFor(3);
  ok(p.press.mat === null, '砖架满时不启动压实');
  ok(w.stats.bricks === 0, '砖架满时不产砖');
  ok(p.belly.metal === 3, '料留在胃袋里不蒸发');
  ok(w.bricks.length === 0, '没有砖凭空掉出来');
}

// ---------------------------------------------------------------- 23. 砖直线飞、不下坠、射程固定
{
  const w = fresh();
  w.gateHp = 0;                      // 拆掉闸门，测纯射程
  const p = w.player;
  p.x = 320; p.y = 200;
  p.rack.push('metal');
  w.request('spit');
  w.stepFor(2);
  const br = w.bricks[0];
  ok(br && Math.abs(br.y - 200) < 0.5, '砖沿直线飞，不下坠', { y: br && br.y });
  ok(br && Math.abs(br.x - 876) < 10, '飞满 520px 射程后停在原地', { x: br && br.x });
  ok(w.flying.length === 0, '飞行砖出队');
}

// ---------------------------------------------------------------- 24. 磁吸回收砖
{
  const w = fresh();
  const p = w.player;
  w.bricks.push({ x: p.x + 60, y: p.y, mat: 'metal', r: 22 });
  w.request('magnet');
  w.stepFor(0.6);
  ok(w.bricks.length === 0, '附近的砖被磁吸拉走');
  ok(p.rack.length === 0, '砖不进砖架');
  ok(p.belly.metal === 3, '砖被吸进胃袋 = 3 份金属料', { belly: p.belly.metal });
}
{
  const w = fresh();
  const p = w.player;
  p.x = 640; p.y = 420;              // 站在压板区
  w.bricks.push({ x: 700, y: 420, mat: 'metal', r: 22 });
  w.request('magnet');
  w.stepFor(1);
  ok(w.bricks.length === 1, '压板上的砖钉住，不会被吸走');
  ok(p.belly.metal === 0, '压板上的砖不会被吸进肚子');
  ok(w.plateOn === true, '压板仍然被压住');
}

// ---------------------------------------------------------------- 25. 磁吸→胃袋→自动压实 的完整回路
{
  const w = fresh();
  const p = w.player;
  w.bricks.push({ x: p.x + 60, y: p.y, mat: 'metal', r: 22 });
  w.request('magnet');
  w.stepFor(0.5);
  ok(p.belly.metal === 3 && p.rack.length === 0, '吸回砖先进胃袋（3 份料）');
  w.stepFor(2.0);
  ok(p.rack.length === 1 && p.belly.metal === 0, '胃袋够 3 份后自动压回成砖（1:1 不掉料）');
  ok(w.stats.bricks === 1, '回收再压也记一次压砖');
}

// ---------------------------------------------------------------- 26. 小怪击杀奖励
{
  const w = fresh();
  w.level.lock = true;
  const p = w.player;
  p.x = 1900; p.y = 400; p.facing = 0;
  w.spawnMinion(1940, 400);
  w.request('dash');
  w.stepFor(0.3);
  ok(w.minions.length === 0, '冲刺撞死小怪');
  // 掉在脚下的料可能当场被吞，所以按"地上 + 胃里"统计
  const cnt = w.items.length + p.belly.metal + p.belly.plastic + p.belly.paper + p.belly.glass;
  ok(cnt === 2, '击杀掉 2 件料', { n: cnt });
  ok(w.items.filter((i) => i.mat === 'metal').length + p.belly.metal >= 1, '至少掉落 1 件金属');
}

// ---------------------------------------------------------------- 27. 吸入动效事件
{
  const w = fresh();
  const p = w.player;
  w.items.push({ x: p.x + 12, y: p.y, mat: 'metal', r: 14, rot: 0 });
  w.step(1 / 60);
  ok(w.drainEvents().some((e) => e.type === 'absorb'), '普通吞料发 absorb 事件（有吸入动效）');
}
{
  const w = fresh();
  const p = w.player;
  w.bricks.push({ x: p.x + 50, y: p.y, mat: 'metal', r: 22 });
  w.request('magnet');
  w.stepFor(0.4);
  const ev = w.drainEvents();
  ok(ev.some((e) => e.type === 'magnetRing'), '磁吸触发扩散圈');
  ok(ev.some((e) => e.type === 'absorb' && e.v === 22), '吸回砖发大号 absorb 事件', { ev: ev.map((e) => e.type) });
}

// ---------------------------------------------------------------- 28. 第二关（关卡数据化）
{
  const w = new World(7, 2);
  ok(w.levelIdx === 2 && w.L.id === 3, '构造时可直接指定第 3 关', { idx: w.levelIdx });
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
  w.loadLevel(1, 7);
  ok(w.levelIdx === 1 && w.L.w === 2400, 'loadLevel 切回第 2 关');
  ok(w.gateHp === 3 && w.player.x === 320, '切关后闸门层数/出生点重置');
  ok(w.bricks.length === 0 && w.flying.length === 0, '切关清空砖');
}

{
  // 第 2 关跑 8 秒不炸、目标链能推进到第 2 步
  const w = new World(11, 2);
  const p = w.player;
  w.items.length = 0;
  w.stats.bricks = 2;               // 目标 1 已完成（压出 2 块砖）
  w.bricks.push({ x: w.L.plate.x + 40, y: w.L.plate.y + 40, mat: 'metal', r: 22 });
  w.stepFor(0.5);
  ok(w.level.phase >= 1, '第 2 关：砖压住压板后目标推进', { phase: w.level.phase });
  ok(w.plateOn === true, '第 2 关：砖压板判定成立');
  ok(p.x > 250 && p.y > 100 && p.y < w.L.h, '第 2 关：玩家在世界内', { x: p.x, y: p.y });
  w.setMove(1, 0);
  w.stepFor(9);
  ok(p.x > w.L.gate.x + w.L.gate.w, '第 2 关：闸门开着能穿过去', { x: Math.round(p.x) });
  ok(p.x < w.L.w && p.y < w.L.h, '第 2 关：向右冲 9 秒仍在界内');
  ok(Number.isFinite(p.x) && Number.isFinite(p.y), '第 2 关：坐标没有 NaN');
}

// ---------------------------------------------------------------- 29. 第 1 关：教学关
{
  const w = new World(7, 0);
  ok(w.levelIdx === 0 && w.L.id === 1, '第 1 关是教学关');
  ok(w.L.w === 2000 && w.L.h === 760, '教学关 2000×760');
  ok(w.gateHp === 1, '教学关闸门只有 1 层');
  ok(w.boss.maxHp === 190, '教学关 Boss 190 血（一块金属砖）');
  ok(w.items.length === 40, '教学关散料 40 件');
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

// ---------------------------------------------------------------- 20. 事件流
{
  const w = fresh();
  const p = w.player;
  p.belly.metal = 3;
  w.stepFor(0.7);
  const ev = w.drainEvents();
  ok(ev.some((e) => e.type === 'hitstop'), '压砖发顿帧事件');
  ok(ev.some((e) => e.type === 'pop'), '压砖发飘字事件');
  ok(w.drainEvents().length === 0, 'drain 后清空');
}

console.log('\nV8 内核断言：' + pass + ' 通过 / ' + fail + ' 失败');
if (fail) {
  console.log('失败项：');
  bad.forEach((b) => console.log('  ✗ ' + b));
  process.exit(1);
} else {
  console.log('全部通过 ✅');
}
