# -*- coding: utf-8 -*-
"""把 RendererV8 的绘制层换成参考游戏的视觉语言：平涂 + 硬投影 + 荧光点缀。
只改画法，不动任何逻辑/签名。"""
import io, os, sys

P = r"D:\vibe coding\垃圾吞噬者\game\assets\scripts\view\RendererV8.ts"
src = io.open(P, encoding="utf-8-sig").read()
orig_len = len(src)

MAT_BLOCK_OLD_START = "const MAT_C: Record<Mat, Color> = {"
MAT_BLOCK_OLD_END = "};"
i = src.index(MAT_BLOCK_OLD_START)
j = src.index(MAT_BLOCK_OLD_END, i) + 2
MAT_NEW = """const MAT_C: Record<Mat, Color> = {
  metal: C(142, 154, 166),
  plastic: C(206, 122, 70),
  paper: C(211, 198, 163),
  glass: C(127, 190, 180),
};

/** 统一视觉参数：整屏降饱和，只有点缀色是亮的（照参考图取色） */
const SK = {
  ink: C(20, 23, 29),
  shadow: C(0, 0, 0, 72),
  grid: C(255, 255, 255, 13),
  ground: [C(106, 88, 64), C(88, 73, 53), C(78, 86, 94)],
  wallTop: C(24, 28, 34),
  steel: C(67, 76, 87),
  steelDark: C(52, 60, 70),
  steelLight: C(96, 108, 122),
  cyan: C(56, 217, 236),
  orange: C(252, 104, 61),
  gold: C(239, 198, 100),
  green: C(121, 225, 74),
  ui: C(25, 28, 34, 236),
};"""
src = src[:i] + MAT_NEW + src[j:]


def swap(src, start_anchor, end_anchor, new_body):
    a = src.index(start_anchor)
    b = src.index(end_anchor, a)
    return src[:a] + new_body + src[b:]


STATIC = """  private drawStaticOnce() {
    const g = this.gStatic;
    const L2 = this.w.L;
    g.clear();

    g.fillColor = SK.ink; g.rect(this.sx(0), this.sy(L2.h), L2.w, L2.h); g.fill();

    // 分区地面：暖棕 -> 深棕 -> 冷灰（压缩大厅）
    for (let i = 0; i < L2.sectors.length; i++) {
      const sc = L2.sectors[i];
      g.fillColor = SK.ground[i % 3];
      g.rect(this.sx(sc.x), this.sy(L2.h), sc.w, L2.h);
      g.fill();
    }

    // 网格：整屏一次 stroke
    g.strokeColor = SK.grid;
    g.lineWidth = 1;
    for (let x = 0; x <= this.w.L.w; x += 84) { g.moveTo(this.sx(x), this.sy(this.w.L.h)); g.lineTo(this.sx(x), this.sy(0)); }
    for (let y = 0; y <= this.w.L.h; y += 84) { g.moveTo(this.sx(0), this.sy(y)); g.lineTo(this.sx(this.w.L.w), this.sy(y)); }
    g.stroke();

    // 顶部压暗带 + 墙脚亮线（整块分区，不靠描边）
    g.fillColor = SK.wallTop; g.rect(this.sx(0), this.sy(this.w.L.h), this.w.L.w, 40); g.fill();
    g.fillColor = C(255, 255, 255, 20); g.rect(this.sx(0), this.sy(this.w.L.h - 40), this.w.L.w, 2); g.fill();

    // 大厅门口危险条：金色
    g.fillColor = C(239, 198, 100, 110);
    for (let x = L2.hall.line; x < L2.w; x += 96) g.rect(this.sx(x), this.sy(14), 44, 10);
    g.fill();

    // 掩体柱：硬投影 -> 柱身 -> 暗底 -> 高光斑
    const cols = this.w.L.cols;
    g.fillColor = SK.shadow;
    for (const c of cols) g.ellipse(this.sx(c.x) + 6, this.sy(c.y) - c.r * 0.62, c.r * 1.02, c.r * 0.4);
    g.fill();
    g.fillColor = C(74, 84, 94);
    for (const c of cols) g.circle(this.sx(c.x), this.sy(c.y), c.r);
    g.fill();
    g.fillColor = C(52, 60, 70);
    for (const c of cols) g.circle(this.sx(c.x), this.sy(c.y) + c.r * 0.22, c.r * 0.82);
    g.fill();
    g.fillColor = C(120, 134, 146, 70);
    for (const c of cols) g.circle(this.sx(c.x) - c.r * 0.3, this.sy(c.y) + c.r * 0.34, c.r * 0.34);
    g.fill();
  }

"""

STATE = """  private drawState() {
    const w = this.w;
    const sig = w.gateHp + '|' + (w.plateOn ? 1 : 0) + '|' + (w.level.lock ? 1 : 0);
    if (sig === this.stateSig) return;
    this.stateSig = sig;

    const g = this.gState;
    g.clear();

    // 压板：平涂台面 + 荧光描边 + 斜纹
    const pl = this.w.L.plate;
    g.fillColor = w.plateOn ? C(56, 82, 50, 235) : C(46, 52, 58, 235);
    g.roundRect(this.sx(pl.x), this.sy(pl.y + pl.h), pl.w, pl.h, 16);
    g.fill();
    g.strokeColor = w.plateOn ? SK.green : C(104, 118, 130, 120);
    g.lineWidth = 3;
    g.roundRect(this.sx(pl.x), this.sy(pl.y + pl.h), pl.w, pl.h, 16);
    g.stroke();
    g.strokeColor = w.plateOn ? C(196, 255, 170, 80) : C(255, 255, 255, 16);
    g.lineWidth = 6;
    for (let i = 0; i < 6; i++) {
      const bx = pl.x + 16 + i * 32;
      g.moveTo(this.sx(bx), this.sy(pl.y + pl.h - 10));
      g.lineTo(this.sx(bx + 20), this.sy(pl.y + 10));
    }
    g.stroke();

    // 闸门：钢门按层留缺口，破掉的层露出暗洞
    const bar = this.w.L.gate;
    const closed = w.gateClosed();
    const top = this.w.L.h - 40, bot = 40;
    const segH = (this.w.L.h - 80) / this.w.L.gate.hp;
    const layerOf = (y: number) => Math.min(this.w.L.gate.hp - 1, Math.floor((y - 40) / segH));
    if (closed) {
      g.fillColor = SK.steel;
      for (let y = bot; y < top; y += 46) if (layerOf(y) < w.gateHp) g.roundRect(this.sx(bar.x), this.sy(y + 34), bar.w, 34, 4);
      g.fill();
      g.fillColor = C(0, 0, 0, 80);
      for (let y = bot; y < top; y += 46) if (layerOf(y) >= w.gateHp) g.rect(this.sx(bar.x), this.sy(y + 34), bar.w, 34);
      g.fill();
      g.strokeColor = SK.steelLight;
      g.lineWidth = 2;
      for (let y = bot; y < top; y += 46) {
        if (layerOf(y) >= w.gateHp) continue;
        g.moveTo(this.sx(bar.x + 5), this.sy(y + 30));
        g.lineTo(this.sx(bar.x + bar.w - 5), this.sy(y + 30));
      }
      g.stroke();
    } else {
      g.fillColor = C(239, 198, 100, 28);
      for (let y = bot; y < top; y += 46) g.rect(this.sx(bar.x), this.sy(y + 34), bar.w, 34);
      g.fill();
    }

    // 大厅落门：金色警示片
    if (w.level.lock) {
      g.fillColor = C(239, 198, 100, 210);
      for (let y = 30; y < this.w.L.h - 30; y += 34) g.rect(this.sx(this.w.L.hall.doorX), this.sy(y + 26), this.w.L.hall.doorW, 26);
      g.fill();
    }
  }

"""

DYN = """  private drawDynamic() {
    const w = this.w;
    const g = this.gDyn;
    g.clear();

    const pl = this.w.L.plate;
    this.label(this.lx(pl.x + pl.w / 2), this.ly(pl.y + pl.h / 2),
      w.plateOn ? '压板 · 已压住' : '压板 · 需压砖', 14, w.plateOn ? C(190, 240, 200) : C(150, 165, 175));
    const bar = this.w.L.gate;
    const closed = w.gateClosed();
    this.label(this.lx(bar.x + bar.w / 2), this.ly(this.w.L.h - 70),
      closed ? '闸门 ' + w.gateHp + '/' + this.w.L.gate.hp : '闸门 · 开', 14, closed ? C(255, 190, 130) : C(123, 224, 74, 220));
    if (w.level.lock) this.label(this.lx(this.w.L.hall.doorX + this.w.L.hall.doorW / 2), this.ly(64), '已封锁', 14, C(255, 150, 120));

    const mins = w.minions;

    // ---- 硬投影：全部砖/料/小怪一次填充
    g.fillColor = SK.shadow;
    for (const br of w.bricks) g.roundRect(this.sx(br.x) - br.r + 4, this.sy(br.y) - br.r * 0.72 - 6, br.r * 2, br.r * 1.44, 7);
    for (const it of w.items) g.ellipse(this.sx(it.x) + 4, this.sy(it.y) - it.r * 0.55, it.r * 0.95, it.r * 0.5);
    for (const m of mins) g.ellipse(this.sx(m.x) + 3, this.sy(m.y) - m.r * 0.6, m.r * 0.98, m.r * 0.55);
    g.fill();

    // ---- 砖：平涂圆角块 + 底沿厚度线
    if (w.bricks.length) {
      for (const mat of MATS) {
        let any = false;
        for (const br of w.bricks) {
          if (br.mat !== mat) continue;
          any = true;
          g.roundRect(this.sx(br.x) - br.r, this.sy(br.y) - br.r * 0.72, br.r * 2, br.r * 1.44, 7);
        }
        if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
      }
      g.strokeColor = C(0, 0, 0, 55);
      g.lineWidth = 3;
      for (const br of w.bricks) {
        const x = this.sx(br.x), y = this.sy(br.y);
        g.moveTo(x - br.r + 5, y + br.r * 0.6);
        g.lineTo(x + br.r - 5, y + br.r * 0.6);
      }
      g.stroke();
    }

    // ---- 散料：按材质合并（4 次填充）
    for (const mat of MATS) {
      let any = false;
      for (const it of w.items) {
        if (it.mat !== mat) continue;
        any = true;
        const x = this.sx(it.x), y = this.sy(it.y), r = it.r;
        if (mat === 'metal') g.roundRect(x - r, y - r, r * 2, r * 2, 4);
        else if (mat === 'plastic') g.circle(x, y, r);
        else if (mat === 'paper') g.roundRect(x - r, y - r * 0.62, r * 2, r * 1.24, 3);
        else { g.moveTo(x, y - r); g.lineTo(x + r, y + r * 0.78); g.lineTo(x - r, y + r * 0.78); g.close(); }
      }
      if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
    }

    // ---- 小怪：身体 -> 下沿暗面 -> 触足 -> 橙眼
    if (mins.length) {
      g.fillColor = C(74, 82, 92);
      for (const m of mins) if (m.hurt <= 0) g.circle(this.sx(m.x), this.sy(m.y), m.r);
      g.fill();
      let hurtAny = false;
      for (const m of mins) if (m.hurt > 0) { if (!hurtAny) { g.fillColor = C(255, 240, 240); hurtAny = true; } g.circle(this.sx(m.x), this.sy(m.y), m.r); }
      if (hurtAny) g.fill();
      g.fillColor = C(44, 50, 58, 150);
      for (const m of mins) g.circle(this.sx(m.x), this.sy(m.y) - m.r * 0.4, m.r * 0.74);
      g.fill();
      g.fillColor = C(56, 63, 72);
      for (const m of mins) {
        const x = this.sx(m.x), y = this.sy(m.y);
        for (const s of [-0.8, 0.8]) g.circle(x + Math.cos(m.face + s) * (m.r + 5), y - Math.sin(m.face + s) * (m.r + 5), 6);
      }
      g.fill();
      g.fillColor = C(252, 104, 61);
      for (const m of mins) g.circle(this.sx(m.x) + Math.cos(m.face) * 8, this.sy(m.y) - Math.sin(m.face) * 8, 5);
      g.fill();
    }

    // ---- 飞行砖
    if (w.flying.length) {
      for (const mat of MATS) {
        let any = false;
        for (const f of w.flying) {
          if (f.mat !== mat) continue;
          any = true;
          const x = this.sx(f.x), y = this.sy(f.y);
          g.roundRect(x - f.r, y - f.r * 0.7, f.r * 2, f.r * 1.4, 6);
        }
        if (any) { g.fillColor = MAT_C[mat]; g.fill(); }
      }
      g.strokeColor = C(255, 255, 255, 120);
      g.lineWidth = 2;
      for (const f of w.flying) {
        const x = this.sx(f.x), y = this.sy(f.y);
        g.roundRect(x - f.r, y - f.r * 0.7, f.r * 2, f.r * 1.4, 6);
      }
      g.stroke();
    }

    this.drawPlayer(w.player);
    this.drawBoss(w.boss);
    this.drawAbsorbs();

    for (const f of this.floaters) this.label(this.lx(f.x), this.ly(f.y), f.text, f.size, f.color);
  }

"""

PLAYER = """  private drawPlayer(p: Player) {
    if (!p.alive) return;
    const g = this.gDyn;
    const x = this.sx(p.x), y = this.sy(p.y);
    const fa = -p.facing;

    // 吞噬范围
    const sr = CFG.player.swallowR * (p.magnetT > 0 ? CFG.skills.magnet.swallowMul : 1);
    g.strokeColor = p.magnetT > 0 ? C(127, 216, 196, 150) : C(56, 217, 236, 50);
    g.lineWidth = 2;
    g.circle(x, y, sr);
    g.stroke();

    // 硬投影
    g.fillColor = C(0, 0, 0, 80);
    g.ellipse(x + 4, y - p.r * 0.62, p.r * 1.02, p.r * 0.42);
    g.fill();

    // 球体：暗底 + 受光面（硬边，不做渐变）
    const flashing = p.invuln > 0 && Math.floor(this.time * 20) % 2 === 0;
    g.fillColor = flashing ? C(255, 240, 240) : C(32, 39, 48);
    g.circle(x, y, p.r);
    g.fill();
    g.fillColor = flashing ? C(255, 220, 220) : C(46, 60, 73);
    g.circle(x - p.r * 0.16, y + p.r * 0.18, p.r * 0.74);
    g.fill();

    // 黑口：朝向前方
    const mx = x + Math.cos(p.facing) * p.r * 0.5;
    const my = y - Math.sin(p.facing) * p.r * 0.5;
    g.fillColor = C(10, 12, 16);
    g.ellipse(mx, my, p.r * 0.54, p.r * 0.46);
    g.fill();
    g.fillColor = C(22, 62, 74);
    g.ellipse(mx, my, p.r * 0.3, p.r * 0.24);
    g.fill();

    // 青色月牙：包住口的一侧
    g.strokeColor = SK.cyan;
    g.lineWidth = 5;
    g.arc(x, y, p.r * 0.94, fa - 1.25, fa + 1.25, false);
    g.stroke();

    // 护盾
    if (p.guardT > 0) {
      g.strokeColor = C(127, 216, 196, 230);
      g.lineWidth = 3;
      g.circle(x, y, p.r + 10);
      g.stroke();
    }
    // 压实进度
    if (p.press.mat) {
      const k = Math.min(1, p.press.t / CFG.player.pressTime);
      g.fillColor = C(0, 0, 0, 170);
      g.roundRect(x - 26, y + p.r + 16, 52, 8, 4);
      g.fill();
      g.fillColor = MAT_C[p.press.mat];
      g.roundRect(x - 26, y + p.r + 16, 52 * k, 8, 4);
      g.fill();
      this.label(this.lx(p.x), this.ly(p.y) - p.r - 34, MAT_NAME[p.press.mat] + '砖 压实中', 13, MAT_C[p.press.mat]);
    }
  }

"""

BOSS = """  private drawBoss(b: Boss) {
    if (b.hp <= 0) return;
    const g = this.gDyn;
    const x = this.sx(b.x), y = this.sy(b.y);
    const r = b.r;
    const hurt = b.hurt > 0;
    const stunned = b.mode === 'stun';

    // 光晕：三层同色叠加，模拟径向（平涂风格里唯一允许的软过渡）
    if (!stunned) {
      g.fillColor = C(252, 104, 61, 12);
      g.circle(x, y, r * 2.3);
      g.fill();
      g.fillColor = C(252, 104, 61, 14);
      g.circle(x, y, r * 1.65);
      g.fill();
    }

    // 硬投影
    g.fillColor = C(0, 0, 0, 84);
    g.ellipse(x + 8, y - r * 0.9, r * 1.04, r * 0.3);
    g.fill();

    // 机身 + 顶盖
    g.fillColor = hurt ? C(255, 240, 240) : (stunned ? C(96, 104, 96) : C(56, 66, 78));
    g.roundRect(x - r, y - r * 0.92, r * 2, r * 1.86, 22);
    g.fill();
    if (!hurt) {
      g.fillColor = stunned ? C(112, 120, 110) : C(70, 82, 96);
      g.roundRect(x - r, y - r * 0.92, r * 2, r * 0.3, 20);
      g.fill();
    }

    // 三道压缩板
    g.fillColor = stunned ? C(104, 112, 102) : C(74, 86, 100);
    for (let i = 0; i < 3; i++) g.roundRect(x - r * 0.86, y - r * 0.56 + i * r * 0.34, r * 1.72, r * 0.23, 9);
    g.fill();
    g.fillColor = C(104, 118, 134, 150);
    for (let i = 0; i < 3; i++) g.roundRect(x - r * 0.86, y - r * 0.56 + i * r * 0.34 + r * 0.03, r * 1.72, r * 0.05, 3);
    g.fill();

    // 底部危险条
    g.fillColor = SK.gold;
    for (let i = 0; i < 7; i++) {
      const sx0 = x - r * 0.78 + i * (r * 1.56 / 7);
      g.moveTo(sx0, y + r * 0.84);
      g.lineTo(sx0 + r * 0.1, y + r * 0.84);
      g.lineTo(sx0 + r * 0.02, y + r * 0.97);
      g.lineTo(sx0 - r * 0.08, y + r * 0.97);
      g.close();
    }
    g.fill();

    // 进料口：朝左（玩家来的方向）
    const open = b.anim;
    const mh = 14 + open * 54;
    g.fillColor = C(14, 17, 21);
    g.roundRect(x - r - 4, y - mh / 2, 26 + open * 22, mh, 7);
    g.fill();
    if (open > 0.3) {
      g.fillColor = SK.orange;
      g.circle(x - r + 8, y, 7);
      g.fill();
    }

    // 状态灯
    g.fillColor = stunned ? SK.green : SK.orange;
    g.circle(x, y - r * 0.78, 12);
    g.fill();
    g.fillColor = C(255, 205, 175);
    g.circle(x - 3, y - r * 0.79, 4);
    g.fill();

    // 预警
    if (b.tele) {
      const tx = this.sx(b.tele.x), ty = this.sy(b.tele.y);
      const k = 1 - b.tele.t / CFG.boss.slamTelegraph;
      g.strokeColor = C(252, 104, 61, 220);
      g.lineWidth = 3;
      g.circle(tx, ty, b.tele.r);
      g.stroke();
      g.fillColor = C(252, 104, 61, 55);
      g.circle(tx, ty, b.tele.r * Math.max(0.1, k));
      g.fill();
      this.label(this.lx(b.tele.x), this.ly(b.tele.y) - b.tele.r - 14, '砸地预警', 14, C(255, 150, 120));
    }
    if (b.mode === 'windupCharge') this.label(this.lx(b.x), this.ly(b.y) - r - 26, '蓄力冲撞', 16, SK.gold);
    if (stunned) this.label(this.lx(b.x), this.ly(b.y) - r - 26, '硬直', 16, C(123, 224, 74));
  }

"""

src = swap(src, "  private drawStaticOnce() {", "  /** 换关后重建静态层", STATIC)
src = swap(src, "  private drawState() {", "  // ------------------------------------------------------------ 三、动态层", STATE)
src = swap(src, "  private drawDynamic() {", "  /** 磁吸扩散圈", DYN)
src = swap(src, "  private drawPlayer(p: Player) {", "  private drawBoss(b: Boss) {", PLAYER)
src = swap(src, "  private drawBoss(b: Boss) {", "  // ------------------------------------------------------------ HUD", BOSS)

io.open(P, "w", encoding="utf-8-sig", newline="\n").write(src)
print("patched", orig_len, "->", len(src))
