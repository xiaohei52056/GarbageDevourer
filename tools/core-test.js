/**
 * 内核单测：用真实 config 跑纯逻辑，不开引擎。
 * 用法：node tools/core-test.js   （先 tsc -p game/tsconfig.core.json）
 */
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const BUILD = path.join(__dirname, 'build', 'core');
const { Game } = require(path.join(BUILD, 'Game.js'));
const { buildConfig } = require(path.join(BUILD, 'ConfigLoader.js'));

const read = (n) => JSON.parse(fs.readFileSync(path.join(ROOT, 'config', n + '.json'), 'utf8'));
const cfg = buildConfig(read('player'), read('modules'), read('garbage'), read('level_01'));

let pass = 0, fail = 0;
function ok(name, cond, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; console.log('  ✗ ' + name + (extra !== undefined ? '  → ' + extra : '')); }
}
function eq(name, a, b) { ok(name + ' (= ' + b + ')', a === b, a); }
function near(name, a, b, tol = 1e-6) { ok(name + ' (≈ ' + b + ')', Math.abs(a - b) <= tol, a); }

function fresh() {
  const g = new Game(cfg);
  g.garbage.length = 0;
  g.enemies.length = 0;
  g.projs.length = 0;
  g.start();
  return g;
}
const step = (g, n, dt = 1 / 60) => { for (let i = 0; i < n; i++) g.update(dt); };

console.log('\n[1] 配置装配');
eq('垃圾种类', cfg.garbage.length, 10);
eq('模块数', cfg.modules.length, 4);
eq('金属料仓容量', cfg.matCapacity.metal, 20);
eq('铁片 mass', cfg.garbage.find((x) => x.key === 'iron').mass, 2);
eq('易拉罐不可磁吸', cfg.garbage.find((x) => x.key === 'can').mag, false);
eq('世界宽度', cfg.level.world.width, 3460);
eq('门数', cfg.level.gates.length, 3);

console.log('\n[2] 单次结算：同一件垃圾只结算一次');
{
  const g = fresh();
  const p = g.player;
  g.spawnGarbage('can', p.x + 20, p.y);
  step(g, 60);
  eq('金属材料', g.materials.metal, 7);
  eq('吞噬计数', g.eaten, 1);
  eq('载荷', Math.round(p.load * 100) / 100, 1);
  eq('残留在场垃圾', g.garbage.length, 0);
}

console.log('\n[3] 纯度：同材质连吞触发倍率');
{
  const g = fresh();
  const p = g.player;
  let expect = 0;
  for (let i = 0; i < 5; i++) {
    g.spawnGarbage('can', p.x + 10, p.y);
    step(g, 30);
    const mult = i + 1 >= 5 ? 1.5 : i + 1 >= 3 ? 1.2 : 1;
    expect += Math.round(7 * mult);
  }
  eq('连吞 5 件后的金属总量', g.materials.metal, Math.min(20, expect));
  near('当前倍率', g.purity.mult, 1.5);
}

console.log('\n[4] 料仓上限');
{
  const g = fresh();
  const p = g.player;
  for (let i = 0; i < 40; i++) g.spawnGarbage('motor', p.x + 8, p.y);
  step(g, 300);
  eq('金属被夹到容量上限', g.materials.metal, 20);
}

console.log('\n[5] 载荷上限');
{
  const g = fresh();
  const p = g.player;
  p.load = 99;
  g.spawnGarbage('motor', p.x + 10, p.y);
  step(g, 60);
  eq('载荷不超过容量', p.load <= cfg.player.loadCapacity, true);
  near('载荷封顶值', p.load, 100, 1e-9);
}

console.log('\n[6] 满载拒吞重物');
{
  const g = fresh();
  const p = g.player;
  p.load = 100;
  g.spawnGarbage('motor', p.x + 10, p.y); // mass 6 > 4.5
  step(g, 60);
  eq('重物没被吞', g.garbage.length, 1);
  eq('金属未被结算', g.materials.metal, 0);
  g.garbage.length = 0;
  g.spawnGarbage('can', p.x + 10, p.y); // mass 1
  step(g, 60);
  eq('轻物仍可吞', g.eaten, 1);
}

console.log('\n[7] 铁门：无撞角撞不开，有撞角三次开');
{
  const g = fresh();
  const gate = g.gates.find((x) => x.type === 'iron');
  const cx = gate.rect.x + gate.rect.w / 2, cy = gate.rect.y + gate.rect.h / 2;
  g.player.x = cx; g.player.y = cy;
  g.tryDash();
  eq('无撞角时门血不变', gate.hp, 3);

  g.player.slots = ['ram', null];
  g.player.dashCD = 0; g.player.energy = 100;
  g.player.x = cx; g.player.y = cy;
  g.tryDash();
  eq('撞角一击 -1', gate.hp, 2);
  g.player.dashCD = 0; g.player.energy = 100; g.player.x = cx; g.player.y = cy;
  g.tryDash();
  g.player.dashCD = 0; g.player.energy = 100; g.player.x = cx; g.player.y = cy;
  g.tryDash();
  eq('三击开门', gate.open, true);
}

console.log('\n[8] 玻璃网：棱镜可切');
{
  const g = fresh();
  const gate = g.gates.find((x) => x.type === 'glass');
  g.player.slots = ['prism', null];
  g.player.x = gate.rect.x + gate.rect.w / 2;
  g.player.y = gate.rect.y + gate.rect.h / 2;
  g.player.dashCD = 0; g.player.energy = 100;
  g.tryDash();
  eq('棱镜一击门血 -1', gate.hp, 1);
  g.player.dashCD = 0; g.player.energy = 100;
  g.tryDash();
  eq('第二击切开', gate.open, true);
}

console.log('\n[9] 打印模块：扣材料、进槽位、不足时拒绝');
{
  const g = fresh();
  g.materials.metal = 20;
  eq('打印撞角成功', g.printModule('ram'), true);
  eq('扣除 8 金属', g.materials.metal, 12);
  eq('槽位 1', g.player.slots[0], 'ram');
  g.materials.plastic = 0;
  eq('塑料不足时拒绝', g.printModule('shield'), false);
  g.materials.plastic = 20;
  g.printModule('shield');
  eq('槽位 2', g.player.slots[1], 'shield');
  g.materials.paper = 20;
  g.printModule('wing');
  eq('第三件顶掉最早', g.player.slots[0], 'shield');
  eq('最新在末位', g.player.slots[1], 'wing');
}

console.log('\n[10] 模块效果：撞角降速、纸翼加速并免油污');
{
  const a = fresh();
  a.axis = { x: 1, y: 0 };
  step(a, 90);
  const base = a.player.vx;

  const b = fresh();
  b.player.slots = ['ram', null];
  b.axis = { x: 1, y: 0 };
  step(b, 90);
  const ram = b.player.vx;

  const c = fresh();
  c.player.slots = ['wing', null];
  c.axis = { x: 1, y: 0 };
  step(c, 90);
  const wing = c.player.vx;

  ok('撞角比裸机慢', ram < base, ram.toFixed(1) + ' vs ' + base.toFixed(1));
  ok('纸翼比裸机快', wing > base, wing.toFixed(1) + ' vs ' + base.toFixed(1));
}

console.log('\n[11] 卸货：清空载荷 + 加分 + 启动分拣中心 + 升机体');
{
  const g = fresh();
  const st = cfg.level.station.rect;
  g.player.x = st.x + st.w / 2;
  g.player.y = st.y + st.h / 2;
  g.player.load = 60;
  const before = g.score;

  step(g, 30);
  eq('卸货中载荷未清', Math.round(g.player.load), 60);
  step(g, 60);
  eq('载荷清空', g.player.load, 0);
  ok('得分增加', g.score > before, g.score - before);
  eq('卸货次数', g.unloads, 1);
  eq('分拣中心已启动', g.stationOn, true);
  eq('Boss 门已开', g.gates.find((x) => x.type === 'boss').open, true);
  eq('机体升到 Lv.2', g.growthLevel, 2);
  ok('吞噬范围变大', g.swallowRadius() > cfg.player.swallowRadius, g.swallowRadius().toFixed(1));
}

console.log('\n[12] Boss：进入场地才生成 + 阶段推进');
{
  const g = fresh();
  g.player.x = 2320; g.player.y = 880;
  step(g, 2);
  eq('未启动分拣中心不生成 Boss', g.boss, null);

  g.stationOn = true;
  g.gates.find((x) => x.type === 'boss').open = true;
  g.player.x = 2320; g.player.y = 880;
  step(g, 2);
  ok('Boss 已生成', !!g.boss);
  eq('Boss 满血', g.boss.hp, 900);
  eq('阶段 1', g.boss.phase, 1);

  g.boss.hp = 599;
  step(g, 2);
  eq('599 → 阶段 2', g.boss.phase, 2);

  g.boss.hp = 299;
  step(g, 2);
  eq('299 → 阶段 3', g.boss.phase, 3);
}

console.log('\n[13] Boss 伤害规则：阶段 1 只有撞角能破甲');
{
  const g = fresh();
  g.stationOn = true;
  g.player.x = 2320; g.player.y = 880;
  step(g, 2);
  const b = g.boss;
  b.x = 2500; b.y = 880;

  // 无撞角
  g.player.slots = [null, null];
  g.player.x = b.x - 40; g.player.y = b.y;
  g.player.dashCD = 0; g.player.energy = 100;
  g.tryDash();
  step(g, 1);
  eq('裸冲撞只造成 16', b.hp, 900 - 16);

  // 有撞角
  g.player.slots = ['ram', null];
  g.player.dashCD = 0; g.player.energy = 100;
  g.player.x = b.x - 40; g.player.y = b.y;
  g.tryDash();
  step(g, 1);
  eq('撞角冲撞造成 96', b.hp, 900 - 16 - 96);
}

console.log('\n[14] 弹盾反弹弹幕');
{
  const g = fresh();
  g.stationOn = true;
  g.player.x = 2320; g.player.y = 880;
  step(g, 2);
  const b = g.boss;
  b.x = 2600; b.y = 880;
  b.hp = 550; step(g, 2); // 进阶段 2
  g.player.slots = ['shield', null];

  g.projs.length = 0;
  g.projs.push({ x: g.player.x + 5, y: g.player.y, vx: -300, vy: 0, r: 14, t: 0, reflect: false });
  step(g, 1);
  const hpBefore = b.hp;
  eq('弹幕被反射而非扣血', g.player.hp, 100);
  step(g, 40);
  ok('弹回后 Boss 掉血', b.hp < hpBefore, hpBefore - b.hp);
}

console.log('\n[15] 相机夹取：不会看到世界外');
{
  const g = fresh();
  g.player.x = 80; g.player.y = 200;
  step(g, 120);
  const z = cfg.level.camera.zoom;
  const hw = g.viewSize.w / (2 * z);
  ok('相机 x 不小于半屏宽', g.cam.x >= hw - 0.5, g.cam.x.toFixed(1) + ' vs ' + hw.toFixed(1));
  ok('相机 y 不小于半屏高', g.cam.y >= g.viewSize.h / (2 * z) - 0.5, g.cam.y.toFixed(1));
}

console.log('\n[16] 胜负与重开');
{
  const g = fresh();
  g.stationOn = true;
  g.player.x = 2320; g.player.y = 880;
  step(g, 2);
  g.boss.hp = 1;
  g.player.slots = ['ram', null];
  g.player.dashCD = 0; g.player.energy = 100;
  g.player.x = g.boss.x - 40; g.player.y = g.boss.y;
  g.tryDash();
  step(g, 2);
  eq('击杀 Boss 进入结算', g.state, 'over');
  eq('判定为胜利', g.won, true);

  g.reset();
  eq('重开回到标题', g.state, 'title');
  eq('重开清空 Boss', g.boss, null);
  eq('重开分数归零', g.score, 0);
  eq('重开垃圾重新生成', g.garbage.length > 0, true);
}

console.log('\n结果：' + pass + ' 通过 / ' + fail + ' 失败\n');
process.exit(fail ? 1 : 0);
