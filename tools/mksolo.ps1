cd 'D:\vibe coding\垃圾吞噬者'
$p = '原型\v6-solo.html'
$s = Get-Content -LiteralPath $p -Raw -Encoding UTF8

# 1 标题
$s = $s.Replace('<title>垃圾吞噬者 V5 · 技能 / Boss 移动 / 小怪</title>', '<title>垃圾吞噬者 V6 · 单人版</title>')

# 2 单玩家 + Boss 血量按单人调
$s = $s.Replace("players: [mkPlayer(0, 660, '#35D6E8', 'p1'), mkPlayer(1, 790, '#FF8A3C', 'p2')],", "players: [mkPlayer(0, 700, '#35D6E8', 'p1')],")
$s = $s.Replace("x: 1420, y: 400, r: 96, hp: 900, mouthR: 64,", "x: 1420, y: 400, r: 96, hp: 760, mouthR: 64,")
$s = $s.Replace("if (b.spawnT <= 0 && G.minions.length < 6) {", "if (b.spawnT <= 0 && G.minions.length < 4) {")

# 3 闸门状态（可被 Boss 撞塌）
$s = $s.Replace("    plate: { on: false },", "    plate: { on: false },`r`n    gate: { hp: 3, flash: 0 },")

# 4 键位：单人 PC
$s = $s.Replace("  p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', spit: 'Space', dash: 'KeyJ', magnet: 'KeyK', guard: 'KeyL' },`r`n  p2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', spit: 'Enter', dash: 'Digit1', magnet: 'Digit2', guard: 'Digit3' },", "  p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', spit: 'Space', dash: 'ShiftLeft', magnet: 'KeyQ', guard: 'KeyE' },")

$oldKey = @'
    for (const id of ['p1', 'p2']) {
      const pl = id === 'p1' ? G.players[0] : G.players[1];
      const c = CONTROL[id];
      if (e.code === c.spit) pl.buffer = FEEL.buffer;
      if (e.code === c.dash) useSkill(pl, 'dash');
      if (e.code === c.magnet) useSkill(pl, 'magnet');
      if (e.code === c.guard) useSkill(pl, 'guard');
    }
'@
$newKey = @'
    const pl = G.players[0], c = CONTROL.p1;
    if (e.code === c.spit) pl.buffer = FEEL.buffer;
    if (e.code === c.dash) useSkill(pl, 'dash');
    if (e.code === c.magnet) useSkill(pl, 'magnet');
    if (e.code === c.guard) useSkill(pl, 'guard');
'@
$s = $s.Replace($oldKey, $newKey)

# 5 开局提示
$s = $s.Replace("msg('P1：WASD 空格吐砖 J冲刺 K磁吸 L护盾　|　P2：方向键 回车 123');", "msg('WASD 移动　空格 吐砖　Shift 冲刺　Q 磁吸　E 护盾　R 重开');")

# 6 闸门碰撞：工具函数
$gateFn = @'
// ------------------------------------------------------------------ 闸门
function gateClosed() { return !G.plate.on && G.gate.hp > 0; }

function hitGate() {
  if (!gateClosed()) return;
  G.gate.hp -= 1; G.gate.flash = .3;
  shake(16); hitstop = Math.max(hitstop, .08);
  burst(CFG.barrier.x + CFG.barrier.w / 2, G.boss.y, '#FF6A3D', 22, 260, .5);
  if (G.gate.hp <= 0) { msg('闸门被撞塌了 —— 它冲过来了'); shake(24); slowmoT = .25; }
  else msg('闸门被撞裂（剩 ' + G.gate.hp + ' 层）');
}

// Boss 不能穿墙：世界边界 + 闸门（从哪边来就推回哪边）
function bossCollide() {
  const b = G.boss, bar = CFG.barrier;
  b.x = clamp(b.x, b.r + 16, WORLD_W - b.r - 16);
  b.y = clamp(b.y, b.r + 16, WORLD_H - b.r - 16);
  if (!gateClosed()) return;
  if (b.x + b.r > bar.x && b.x - b.r < bar.x + bar.w) {
    const penL = (b.x + b.r) - bar.x;
    const penR = (bar.x + bar.w) - (b.x - b.r);
    b.x = penL < penR ? bar.x - b.r : bar.x + bar.w + b.r;
    if (b.mode === 'charge') {
      hitGate();
      b.mode = 'stun'; b.stun = 1.1; b.modeT = 1.1;
      shake(18); punch(-1, 0, 16);
    }
  }
}

'@
$s = $s.Replace("// ------------------------------------------------------------------ Boss AI", $gateFn + "// ------------------------------------------------------------------ Boss AI")

# 7 Boss AI 末尾调用
$s = $s.Replace("  // 吐小怪`r`n  b.spawnT -= dt;", "  bossCollide();`r`n`r`n  // 吐小怪`r`n  b.spawnT -= dt;")

# 8 闸门判定统一
$s = $s.Replace("    if (!G.plate.on) {`r`n      const bar = CFG.barrier;", "    if (gateClosed()) {`r`n      const bar = CFG.barrier;")
$s = $s.Replace("  if (!G.plate.on) {`r`n    g.fillStyle = '#4a5560';", "  if (gateClosed()) {`r`n    g.fillStyle = '#4a5560';")

# 9 砖被闸门挡住
$s = $s.Replace("    if (f.y > WORLD_H - 26) { f.y = WORLD_H - 26; land(f, i); continue; }", "    if (gateClosed() && f.x + f.r > CFG.barrier.x && f.x - f.r < CFG.barrier.x + CFG.barrier.w) { land(f, i); continue; }`r`n    if (f.y > WORLD_H - 26) { f.y = WORLD_H - 26; land(f, i); continue; }")

# 10 HUD：只留一个面板
$s = $s.Replace("  drawPanel(14, 10, G.players[0], 'P1　WASD 移动　空格 吐砖');`r`n  drawPanel(14, 138, G.players[1], 'P2　方向键 移动　回车 吐砖');", "  drawPanel(14, 10, G.players[0], '单人　WASD 移动　空格 吐砖');")

# 11 触屏按钮：三技能 + 吐砖，统一坐标表
$s = $s.Replace("    const kc = p.controls === 'p1' ? ['J', 'K', 'L'][i] : ['1', '2', '3'][i];", "    const kc = ['Shift', 'Q', 'E'][i];")

$oldBtn = @'
  const btns = [
    { k: 'dash', x: VIEW_W - 370, r: 44 },
    { k: 'magnet', x: VIEW_W - 250, r: 38 },
  ];
  for (const bt of btns) {
'@
$newBtn = @'
  const btns = [
    { k: 'dash', x: VIEW_W - 500, r: 36 },
    { k: 'magnet', x: VIEW_W - 400, r: 36 },
    { k: 'guard', x: VIEW_W - 300, r: 36 },
  ];
  for (const bt of btns) {
'@
$s = $s.Replace($oldBtn, $newBtn)

$oldPtr = @'
  const pl = G.players[0];
  if (p.x > VIEW_W - 150 && p.y > VIEW_H - 150) { pl.buffer = FEEL.buffer; return; }
  if (p.x > VIEW_W - 300 && p.x < VIEW_W - 160 && p.y > VIEW_H - 150) { useSkill(pl, 'magnet'); return; }
  if (p.x > VIEW_W - 430 && p.x < VIEW_W - 310 && p.y > VIEW_H - 150) { useSkill(pl, 'dash'); return; }
'@
$newPtr = @'
  const pl = G.players[0];
  if (Math.hypot(p.x - (VIEW_W - 118), p.y - (VIEW_H - 104)) < 68) { pl.buffer = FEEL.buffer; return; }
  const map = [['dash', VIEW_W - 500], ['magnet', VIEW_W - 400], ['guard', VIEW_W - 300]];
  for (const [k, bx] of map) {
    if (Math.hypot(p.x - bx, p.y - (VIEW_H - 100)) < 46) { useSkill(pl, k); return; }
  }
'@
$s = $s.Replace($oldPtr, $newPtr)

# 12 调试钩子改名
$s = $s.Replace("window.__V5 = {", "window.__V6 = {")
$s = $s.Replace("  get G() { return G; },", "  get G() { return G; },`r`n  __legacy: true,")

Set-Content -LiteralPath $p -Value $s -Encoding UTF8 -NoNewline

$checks = @('gateClosed','bossCollide','__V6','ShiftLeft','hp: 760')
foreach ($c in $checks) {
  $n = (Select-String -LiteralPath $p -Pattern ([regex]::Escape($c)) -AllMatches | ForEach-Object { $_.Matches.Count } | Measure-Object -Sum).Sum
  "$c => $n"
}
"drawPanel calls: " + (Select-String -LiteralPath $p -Pattern 'drawPanel\(14').Count
