# -*- coding: utf-8 -*-
"""美术优化第二轮：地面分层、物件厚度、吞噬者口部呼吸+胃袋环、Boss 灯与喉道、飞砖尾迹。"""
import io

P = r"D:\vibe coding\垃圾吞噬者\game\assets\scripts\view\RendererV8.ts"
s = io.open(P, encoding="utf-8-sig").read()


def rep(old, new, must=True):
    global s
    if old not in s:
        if must:
            raise SystemExit("NOT FOUND >>> " + old[:70])
        return
    s = s.replace(old, new, 1)


# ---------- 0. 压暗工具 ----------
rep("const SK = {", """const dk = (col: Color, k: number) => C(Math.round(col.r * k), Math.round(col.g * k), Math.round(col.b * k), col.a);

const SK = {""")

# ---------- 1. 地面分层 ----------
rep("""    // 网格：整屏一次 stroke
    g.strokeColor = SK.grid;""", """    // 地面分层：上下压暗带（纯色，不做纹理）
    g.fillColor = C(0, 0, 0, 26);
    g.rect(this.sx(0), this.sy(96), this.w.L.w, 96);
    g.fill();
    g.fillColor = C(0, 0, 0, 16);
    g.rect(this.sx(0), this.sy(this.w.L.h), this.w.L.w, 70);
    g.fill();

    // 分区接缝：每道 6px 深色地贴
    g.fillColor = C(0, 0, 0, 30);
    for (const sc of L2.sectors) g.rect(this.sx(sc.x) - 3, this.sy(this.w.L.h), 6, this.w.L.h);
    g.fill();

    // 网格：整屏一次 stroke
    g.strokeColor = SK.grid;""")

rep("""    for (let y = 0; y <= this.w.L.h; y += 84) { g.moveTo(this.sx(0), this.sy(y)); g.lineTo(this.sx(this.w.L.w), this.sy(y)); }
    g.stroke();""", """    for (let y = 0; y <= this.w.L.h; y += 84) { g.moveTo(this.sx(0), this.sy(y)); g.lineTo(this.sx(this.w.L.w), this.sy(y)); }
    g.stroke();

    // 地板拼缝：每 4 格一条
    g.strokeColor = C(0, 0, 0, 22);
    g.lineWidth = 2;
    for (let x = 0; x <= this.w.L.w; x += 336) { g.moveTo(this.sx(x), this.sy(this.w.L.h)); g.lineTo(this.sx(x), this.sy(0)); }
    for (let y = 0; y <= this.w.L.h; y += 336) { g.moveTo(this.sx(0), this.sy(y)); g.lineTo(this.sx(this.w.L.w), this.sy(y)); }
    g.stroke();""")

# ---------- 2. 物件厚度：投影后再来一层"底厚" ----------
rep("""    for (const m of mins) g.ellipse(this.sx(m.x) + 3, this.sy(m.y) - m.r * 0.6, m.r * 0.98, m.r * 0.55);
    g.fill();""", """    for (const m of mins) g.ellipse(this.sx(m.x) + 3, this.sy(m.y) - m.r * 0.6, m.r * 0.98, m.r * 0.55);
    g.fill();

    // 底厚：砖/料往下压 4px 的暗面，制造"有厚度"的错觉
    g.fillColor = C(0, 0, 0, 46);
    for (const br of w.bricks) g.roundRect(this.sx(br.x) - br.r, this.sy(br.y) - br.r * 0.72 - 5, br.r * 2, br.r * 1.44, 7);
    for (const it of w.items) {
      const x = this.sx(it.x), y = this.sy(it.y) - 4, r = it.r;
      if (it.mat === 'metal') g.roundRect(x - r, y - r, r * 2, r * 2, 4);
      else if (it.mat === 'plastic') g.circle(x, y, r);
      else if (it.mat === 'paper') g.roundRect(x - r, y - r * 0.62, r * 2, r * 1.24, 3);
      else { g.moveTo(x, y + r); g.lineTo(x + r, y - r * 0.78); g.lineTo(x - r, y - r * 0.78); g.close(); }
    }
    g.fill();""")

# ---------- 3. 飞砖尾迹 ----------
rep("""      g.strokeColor = C(255, 255, 255, 120);
      g.lineWidth = 2;
      for (const f of w.flying) {""", """      // 尾迹：速度反方向两颗淡点
      g.fillColor = C(255, 255, 255, 55);
      for (const f of w.flying) {
        const x = this.sx(f.x), y = this.sy(f.y);
        g.circle(x - f.vx * 0.05, y + f.vy * 0.05, f.r * 0.5);
        g.circle(x - f.vx * 0.1, y + f.vy * 0.1, f.r * 0.26);
      }
      g.fill();

      g.strokeColor = C(255, 255, 255, 120);
      g.lineWidth = 2;
      for (const f of w.flying) {""")

# ---------- 4. 吞噬者：呼吸 + 胃袋环 ----------
OLD_PLAYER_TAIL = """    // 护盾
    if (p.guardT > 0) {
      g.strokeColor = C(127, 216, 196, 230);
      g.lineWidth = 3;
      g.circle(x, y, p.r + 10);
      g.stroke();
    }"""

NEW_PLAYER_TAIL = """    // 胃袋进度环：四段彩色弧，按各材质攒的比例点亮
    const need = CFG.player.pressNeed;
    for (let mi = 0; mi < MATS.length; mi++) {
      const mat = MATS[mi];
      const k = Math.min(1, p.belly[mat] / need);
      if (k <= 0) continue;
      g.fillColor = MAT_C[mat];
      const base = p.facing + 1.15 + mi * 0.95;
      const n = Math.max(1, Math.round(k * 6));
      for (let j = 0; j < n; j++) {
        const a = base + j * 0.115;
        g.circle(x + Math.cos(a) * (p.r + 7), y - Math.sin(a) * (p.r + 7), 2.2);
      }
      g.fill();
    }

    // 护盾
    if (p.guardT > 0) {
      g.strokeColor = C(127, 216, 196, 230);
      g.lineWidth = 3;
      g.circle(x, y, p.r + 10);
      g.stroke();
    }"""
rep(OLD_PLAYER_TAIL, NEW_PLAYER_TAIL)

# 口部与身体加呼吸
rep("""    // 黑口：朝向前方
    const mx = x + Math.cos(p.facing) * p.r * 0.5;
    const my = y - Math.sin(p.facing) * p.r * 0.5;
    g.fillColor = C(10, 12, 16);
    g.ellipse(mx, my, p.r * 0.54, p.r * 0.46);
    g.fill();
    g.fillColor = C(22, 62, 74);
    g.ellipse(mx, my, p.r * 0.3, p.r * 0.24);
    g.fill();""", """    // 黑口：朝向前方，呼吸开合（吞吐时张得更大）
    const breath = 0.9 + 0.12 * Math.sin(this.time * 4.2);
    const openK = Math.min(1.5, breath + (p.magnetT > 0 ? 0.22 : 0) + (p.press.mat ? 0.1 : 0));
    const mx = x + Math.cos(p.facing) * p.r * 0.5 * openK;
    const my = y - Math.sin(p.facing) * p.r * 0.5 * openK;
    g.fillColor = C(10, 12, 16);
    g.ellipse(mx, my, p.r * 0.56 * openK, p.r * 0.46 * openK);
    g.fill();
    g.fillColor = C(22, 62, 74);
    g.ellipse(mx, my, p.r * 0.32 * openK, p.r * 0.25 * openK);
    g.fill();""")

# 身体轻微上下浮
rep("""    // 硬投影
    g.fillColor = C(0, 0, 0, 80);
    g.ellipse(x + 4, y - p.r * 0.62, p.r * 1.02, p.r * 0.42);
    g.fill();""", """    // 硬投影（本体有轻微呼吸起伏，影子不跟着动）
    g.fillColor = C(0, 0, 0, 80);
    g.ellipse(x + 4, y - p.r * 0.66, p.r * 1.0, p.r * 0.4);
    g.fill();""")

# ---------- 5. Boss：三连指示灯 + 喉道 ----------
rep("""    // 状态灯
    g.fillColor = stunned ? SK.green : SK.orange;
    g.circle(x, y - r * 0.78, 12);
    g.fill();
    g.fillColor = C(255, 205, 175);
    g.circle(x - 3, y - r * 0.79, 4);
    g.fill();""", """    // 状态灯：主灯 + 两侧呼吸小灯
    const pulse = 0.55 + 0.45 * Math.sin(this.time * 3.4);
    const lamp = stunned ? SK.green : SK.orange;
    g.fillColor = C(lamp.r, lamp.g, lamp.b, (160 * pulse) | 0);
    g.circle(x - 30, y - r * 0.78, 5);
    g.circle(x + 30, y - r * 0.78, 5);
    g.fill();
    g.fillColor = lamp;
    g.circle(x, y - r * 0.78, 12);
    g.fill();
    g.fillColor = C(255, 205, 175);
    g.circle(x - 3, y - r * 0.79, 4);
    g.fill();

    // 张嘴时露出内部喉道（两层同心，不用渐变）
    if (open > 0.25) {
      const hx0 = x - r + 10 + open * 12;
      g.fillColor = C(120, 34, 24, 220);
      g.ellipse(hx0, y, 16 + open * 12, 10 + open * 20);
      g.fill();
      g.fillColor = C(196, 62, 40, 230);
      g.ellipse(hx0 + 4, y, 8 + open * 6, 4 + open * 10);
      g.fill();
    }""")

io.open(P, "w", encoding="utf-8-sig", newline="\n").write(s)
print("art2 patched")
