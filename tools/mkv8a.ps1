cd 'D:\vibe coding\垃圾吞噬者'
$p = '原型\v8-level-space.html'
$s = Get-Content -LiteralPath $p -Raw -Encoding UTF8
$n = "`n"

# 1 世界加宽
$s = $s.Replace("const WORLD_W = 1800, WORLD_H = 760;", "const WORLD_W = 2400, WORLD_H = 760;")

# 2 掩体柱 + 大厅门常量（放在 CFG 之后）
$cols = @'
// 压缩机大厅的掩体柱（挡人、挡 Boss 冲撞、挡砖）
const COLS = [
  { x: 1780, y: 220, r: 44 },
  { x: 1780, y: 560, r: 44 },
  { x: 2150, y: 170, r: 44 },
  { x: 2150, y: 610, r: 44 },
];
const HALL_X = 1560;   // 大厅入口（锁场线）
const HALL_DOOR = { x: 1522, w: 34 };

'@
$s = $s.Replace("// 技能表（CD 秒、效果数值）", $cols + "// 技能表（CD 秒、效果数值）")

# 3 出生点挪到废料场左侧
$s = $s.Replace("players: [mkPlayer(0, 700, '#35D6E8', 'p1')],", "players: [mkPlayer(0, 320, '#35D6E8', 'p1')],")
$s = $s.Replace("cam: { x: 760, y: 400, px: 0, py: 0 }, shake: 0,", "cam: { x: 460, y: 420, px: 0, py: 0 }, shake: 0,")

# 4 Boss 挪到大厅右侧
$s = $s.Replace("x: 1420, y: 400, r: 96, hp: 760, mouthR: 64,", "x: 2100, y: 400, r: 96, hp: 760, mouthR: 64,")
$s = $s.Replace("b.tx = clamp(b.x + (Math.random() - .5) * 380, 1240, WORLD_W - 200);", "b.tx = clamp(b.x + (Math.random() - .5) * 380, 1760, WORLD_W - 160);")
$s = $s.Replace("b.ty = clamp(b.y + (Math.random() - .5) * 340, 200, WORLD_H - 200);", "b.ty = clamp(b.y + (Math.random() - .5) * 300, 180, WORLD_H - 180);")

# 5 关卡状态加锁场标记
$s = $s.Replace("level: { phase: 0, time: 0, bannerT: 0, banner: '', done: false, grade: '' },", "level: { phase: 0, time: 0, bannerT: 0, banner: '', done: false, grade: '', lock: false, doorA: 0 },")

# 6 碰撞工具函数（放在 gateClosed 之前）
$tools = @'
// ------------------------------------------------------------------ 掩体 / 大厅门
function resolveCols(ent) {
  for (const c of COLS) {
    const dx = ent.x - c.x, dy = ent.y - c.y;
    const d = Math.hypot(dx, dy), min = c.r + ent.r;
    if (d < min && d > 0.001) {
      ent.x = c.x + dx / d * min;
      ent.y = c.y + dy / d * min;
      return c;
    }
  }
  return null;
}

function bossCols() {
  const b = G.boss;
  const hit = resolveCols(b);
  if (hit && b.mode === 'charge') {
    b.mode = 'stun'; b.stun = 1.3; b.modeT = 1.3;
    shake(20); punch(-1, 0, 18);
    hitstop = Math.max(hitstop, .09);
    burst(hit.x, hit.y, '#9fb0bd', 22, 300, .5);
    pop(hit.x, hit.y - 60, '撞柱！', '#FFC53D', 20);
    msg('它撞在柱子上 —— 硬直 1.3 秒');
  }
}

'@
$s = $s.Replace("// ------------------------------------------------------------------ 闸门", $tools + "// ------------------------------------------------------------------ 闸门")

# 7 Boss 碰撞后处理掩体
$s = $s.Replace("  bossCollide();`n", "  bossCollide();`n  bossCols();`n")

# 8 玩家移动后处理掩体 + 大厅锁
$s = $s.Replace("    pl.x = clamp(pl.x + pl.vx * dt, 40, WORLD_W - 40);", $("    pl.x = clamp(pl.x + pl.vx * dt, 40, WORLD_W - 40);" + $n + "    resolveCols(pl);" + $n + "    if (G.level.lock && pl.x < HALL_X - pl.r) { pl.x = HALL_X - pl.r; pl.vx = Math.max(0, pl.vx); }" + $n + "    if (!G.level.lock && pl.x > HALL_X) {" + $n + "      G.level.lock = true; G.level.bannerT = 2.2; G.level.banner = '大厅封锁 —— 打爆压缩机';" + $n + "      msg('身后闸门落下了，只能往前打'); shake(12); flashScreen('255,106,61');" + $n + "    }"))

Set-Content -LiteralPath $p -Value $s -Encoding UTF8 -NoNewline

foreach ($c in @('const COLS', 'HALL_X', 'resolveCols(pl)', 'bossCols();', 'lock: false')) {
  $cnt = (Select-String -LiteralPath $p -Pattern ([regex]::Escape($c)) -AllMatches | ForEach-Object { $_.Matches.Count } | Measure-Object -Sum).Sum
  "$c => $cnt"
}
