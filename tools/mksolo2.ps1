cd 'D:\vibe coding\垃圾吞噬者'
$p = '原型\v6-solo.html'
$s = Get-Content -LiteralPath $p -Raw -Encoding UTF8
$n = "`n"

# 键位
$s = $s.Replace("  p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', spit: 'Space', dash: 'KeyJ', magnet: 'KeyK', guard: 'KeyL' },${n}  p2: { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', spit: 'Enter', dash: 'Digit1', magnet: 'Digit2', guard: 'Digit3' },", "  p1: { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', spit: 'Space', dash: 'ShiftLeft', magnet: 'KeyQ', guard: 'KeyE' },")

# 闸门对象
if ($s -notmatch 'gate:') { $s = $s.Replace("    plate: { on: false },", "    plate: { on: false },${n}    gate: { hp: 3, flash: 0 },") }

# Boss AI 内调用碰撞
$s = $s.Replace("  // 吐小怪${n}  b.spawnT -= dt;", "  bossCollide();${n}${n}  // 吐小怪${n}  b.spawnT -= dt;")

# 闸门判定
$s = $s.Replace("    if (!G.plate.on) {${n}      const bar = CFG.barrier;", "    if (gateClosed()) {${n}      const bar = CFG.barrier;")
$s = $s.Replace("  if (!G.plate.on) {${n}    g.fillStyle = '#4a5560';", "  if (gateClosed()) {${n}    g.fillStyle = '#4a5560';")

# 砖被闸门挡住
$s = $s.Replace("    if (f.y > WORLD_H - 26) { f.y = WORLD_H - 26; land(f, i); continue; }", "    if (gateClosed() && f.x + f.r > CFG.barrier.x && f.x - f.r < CFG.barrier.x + CFG.barrier.w) { land(f, i); continue; }${n}    if (f.y > WORLD_H - 26) { f.y = WORLD_H - 26; land(f, i); continue; }")

# HUD 单面板 + 键位提示
$s = $s.Replace("  drawPanel(14, 10, G.players[0], 'P1　WASD 移动　空格 吐砖');${n}  drawPanel(14, 138, G.players[1], 'P2　方向键 移动　回车 吐砖');", "  drawPanel(14, 10, G.players[0], '单人　WASD 移动　空格 吐砖');")
$s = $s.Replace("    const kc = p.controls === 'p1' ? ['J', 'K', 'L'][i] : ['1', '2', '3'][i];", "    const kc = ['Shift', 'Q', 'E'][i];")

# 触屏按钮
$s = $s.Replace("    { k: 'dash', x: VIEW_W - 370, r: 44 },${n}    { k: 'magnet', x: VIEW_W - 250, r: 38 },", "    { k: 'dash', x: VIEW_W - 500, r: 36 },${n}    { k: 'magnet', x: VIEW_W - 400, r: 36 },${n}    { k: 'guard', x: VIEW_W - 300, r: 36 },")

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
  for (const kv of map) {
    if (Math.hypot(p.x - kv[1], p.y - (VIEW_H - 100)) < 46) { useSkill(pl, kv[0]); return; }
  }
'@
$s = $s.Replace($oldPtr, $newPtr)

Set-Content -LiteralPath $p -Value $s -Encoding UTF8 -NoNewline

foreach ($c in @('ShiftLeft', 'bossCollide()', 'gate: {', 'gateClosed()', 'const kc = ', "drawPanel(14")) {
  $cnt = (Select-String -LiteralPath $p -Pattern ([regex]::Escape($c)) -AllMatches | ForEach-Object { $_.Matches.Count } | Measure-Object -Sum).Sum
  "$c => $cnt"
}
"plate.on 残留: " + (Select-String -LiteralPath $p -Pattern '!G\.plate\.on').Count
