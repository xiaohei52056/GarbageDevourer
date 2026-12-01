cd 'D:\vibe coding\垃圾吞噬者'
$p = '原型\v6-solo.html'
$s = Get-Content -LiteralPath $p -Raw -Encoding UTF8

# 触屏判定
if ($s -notmatch 'const TOUCH') {
  $s = $s.Replace("const MAT = {", "const TOUCH = ('ontouchstart' in window) || (navigator.maxTouchPoints || 0) > 0;`n`nconst MAT = {")
}

# 桌面端隐藏触屏按钮
$oldBtn = @'
  // 右下技能键（触屏 P1）
  const btns = [
    { k: 'dash', x: VIEW_W - 500, r: 36 },
    { k: 'magnet', x: VIEW_W - 400, r: 36 },
    { k: 'guard', x: VIEW_W - 300, r: 36 },
  ];
  for (const bt of btns) {
    const s = SKILLS[bt.k], pl = G.players[0];
    const ready = pl.sk[bt.k] <= 0;
    g.fillStyle = ready ? 'rgba(53,214,232,.18)' : 'rgba(255,255,255,.05)';
    g.beginPath(); g.arc(bt.x, VIEW_H - 100, bt.r, 0, 6.28); g.fill();
    g.strokeStyle = ready ? s.color : '#3b464f'; g.lineWidth = 3;
    g.beginPath(); g.arc(bt.x, VIEW_H - 100, bt.r, 0, 6.28); g.stroke();
    g.fillStyle = ready ? '#e8eef2' : '#6b7278'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
    g.fillText(s.name, bt.x, VIEW_H - 96);
    g.textAlign = 'left';
  }
  const spx = VIEW_W - 118, spy = VIEW_H - 104;
  g.fillStyle = G.players[0].rack.length ? 'rgba(53,214,232,.22)' : 'rgba(255,255,255,.06)';
  g.beginPath(); g.arc(spx, spy, 62, 0, 6.28); g.fill();
  g.strokeStyle = G.players[0].rack.length ? '#35D6E8' : '#3b464f'; g.lineWidth = 3;
  g.beginPath(); g.arc(spx, spy, 62, 0, 6.28); g.stroke();
  g.fillStyle = '#e8eef2'; g.font = 'bold 17px sans-serif'; g.textAlign = 'center';
  g.fillText('吐砖', spx, spy + 2);
  g.textAlign = 'left';
'@
$newBtn = @'
  // 触屏虚拟键（桌面端不显示，避免遮住 Boss）
  if (TOUCH) {
    g.fillStyle = 'rgba(6,9,11,.72)'; g.fillRect(0, VIEW_H - 96, VIEW_W, 96);
    const btns = [
      { k: 'dash', x: VIEW_W - 500, r: 36 },
      { k: 'magnet', x: VIEW_W - 400, r: 36 },
      { k: 'guard', x: VIEW_W - 300, r: 36 },
    ];
    for (const bt of btns) {
      const sk = SKILLS[bt.k], pl = G.players[0];
      const ready = pl.sk[bt.k] <= 0;
      g.fillStyle = ready ? 'rgba(53,214,232,.18)' : 'rgba(255,255,255,.05)';
      g.beginPath(); g.arc(bt.x, VIEW_H - 100, bt.r, 0, 6.28); g.fill();
      g.strokeStyle = ready ? sk.color : '#3b464f'; g.lineWidth = 3;
      g.beginPath(); g.arc(bt.x, VIEW_H - 100, bt.r, 0, 6.28); g.stroke();
      g.fillStyle = ready ? '#e8eef2' : '#6b7278'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
      g.fillText(sk.name, bt.x, VIEW_H - 96);
      g.textAlign = 'left';
    }
    const spx = VIEW_W - 118, spy = VIEW_H - 104;
    g.fillStyle = G.players[0].rack.length ? 'rgba(53,214,232,.22)' : 'rgba(255,255,255,.06)';
    g.beginPath(); g.arc(spx, spy, 62, 0, 6.28); g.fill();
    g.strokeStyle = G.players[0].rack.length ? '#35D6E8' : '#3b464f'; g.lineWidth = 3;
    g.beginPath(); g.arc(spx, spy, 62, 0, 6.28); g.stroke();
    g.fillStyle = '#e8eef2'; g.font = 'bold 17px sans-serif'; g.textAlign = 'center';
    g.fillText('吐砖', spx, spy + 2);
    g.textAlign = 'left';
  }
'@
$s = $s.Replace($oldBtn, $newBtn)

# 桌面端不接管鼠标
$s = $s.Replace("cv.addEventListener('pointerdown', (ev) => {`n  const p = toLocal(ev);", "cv.addEventListener('pointerdown', (ev) => {`n  if (!TOUCH) return;`n  const p = toLocal(ev);")

Set-Content -LiteralPath $p -Value $s -Encoding UTF8 -NoNewline
"TOUCH=" + (Select-String -LiteralPath $p -Pattern 'const TOUCH').Count
"if \(TOUCH\)=" + (Select-String -LiteralPath $p -Pattern 'if \(TOUCH\) \{').Count
