# -*- coding: utf-8 -*-
"""HUD 换成参考图的胶囊 + 圆钮体系。"""
import io

P = r"D:\vibe coding\垃圾吞噬者\game\assets\scripts\view\RendererV8.ts"
s = io.open(P, encoding="utf-8-sig").read()

OLD_SKILL = """    let sxp = DW / 2 - 26 - 3 * 76;
    for (let i = 0; i < skills.length; i++) {
      const [name, cd, maxCd] = skills[i];
      const active = i === 0 ? p.dashT > 0 : i === 1 ? p.magnetT > 0 : p.guardT > 0;
      g.fillColor = active ? C(53, 214, 232, 220) : C(18, 24, 30, 210);
      g.roundRect(sxp, -DH / 2 + 54, 68, 56, 8);
      g.fill();
      g.strokeColor = active ? C(53, 214, 232) : C(70, 84, 94);
      g.lineWidth = 2;
      g.roundRect(sxp, -DH / 2 + 54, 68, 56, 8);
      g.stroke();
      if (cd > 0) {
        g.fillColor = C(0, 0, 0, 150);
        g.rect(sxp, -DH / 2 + 54, 68, 56 * (cd / maxCd));
        g.fill();
      }
      this.label(sxp + 34, -DH / 2 + 88, name, 15, cd > 0 ? C(140, 150, 158) : C(236, 242, 246));
      this.label(sxp + 34, -DH / 2 + 66, cd > 0 ? cd.toFixed(1) : ['L', 'K', 'E'][i], 12, C(150, 165, 175));
      sxp += 76;
    }"""

NEW_SKILL = """    const RING = [C(239, 198, 100), C(56, 217, 236), C(121, 225, 74)];
    const KEYS = ['L', 'K', 'E'];
    let sxp = DW / 2 - 24 - 3 * 84;
    for (let i = 0; i < skills.length; i++) {
      const [name, cd, maxCd] = skills[i];
      const active = i === 0 ? p.dashT > 0 : i === 1 ? p.magnetT > 0 : p.guardT > 0;
      const cx = sxp + 34, cy = -DH / 2 + 84;
      g.fillColor = C(0, 0, 0, 105);
      g.circle(cx + 2, cy - 5, 34);
      g.fill();
      g.fillColor = active ? C(30, 46, 52, 240) : C(26, 29, 35, 240);
      g.circle(cx, cy, 34);
      g.fill();
      g.strokeColor = active ? C(214, 250, 255) : RING[i];
      g.lineWidth = 3;
      g.circle(cx, cy, 34);
      g.stroke();
      if (cd > 0) {
        g.fillColor = C(8, 10, 14, 165);
        g.circle(cx, cy, 33);
        g.fill();
      }
      this.label(cx, cy + 9, name, 15, cd > 0 ? C(140, 150, 158) : C(240, 238, 232));
      this.label(cx, cy - 13, cd > 0 ? cd.toFixed(1) : KEYS[i], 12, cd > 0 ? C(150, 165, 175) : RING[i]);
      sxp += 84;
    }"""

assert OLD_SKILL in s, "skill block not found"
s = s.replace(OLD_SKILL, NEW_SKILL)

# 血条 -> 胶囊，底色统一深色
s = s.replace("""    g.fillColor = C(0, 0, 0, 160);
    g.roundRect(hx, hy, 260, 22, 6);
    g.fill();""",
"""    g.fillColor = SK.ui;
    g.roundRect(hx, hy, 260, 22, 11);
    g.fill();""")
s = s.replace("g.roundRect(hx + 2, hy + 2, 256 * hk, 18, 5);",
              "g.roundRect(hx + 3, hy + 3, 254 * hk, 16, 8);")

# 右侧目标面板 -> 深色胶囊面板
s = s.replace("""    g.fillColor = C(10, 14, 18, 200);
    g.roundRect(ox, oy - 132, 288, 132, 10);
    g.fill();
    g.strokeColor = C(58, 74, 84);""",
"""    g.fillColor = C(21, 24, 30, 234);
    g.roundRect(ox, oy - 132, 288, 132, 14);
    g.fill();
    g.strokeColor = C(58, 66, 76);""")
s = s.replace("""    g.strokeColor = C(58, 74, 84);
    g.lineWidth = 2;
    g.roundRect(ox, oy - 132, 288, 132, 10);
    g.stroke();""",
"""    g.strokeColor = C(58, 66, 76);
    g.lineWidth = 2;
    g.roundRect(ox, oy - 132, 288, 132, 14);
    g.stroke();""")

# Boss 血条胶囊化 + 金边
s = s.replace("""      g.fillColor = C(0, 0, 0, 170);
      g.roundRect(bx2 - 4, by2 - 4, bw + 8, 26, 6);
      g.fill();""",
"""      g.fillColor = C(20, 23, 29, 238);
      g.roundRect(bx2 - 5, by2 - 5, bw + 10, 28, 14);
      g.fill();""")
s = s.replace("""      g.fillColor = C(255, 106, 61);
      g.roundRect(bx2, by2, bw * (w.boss.hp / w.boss.maxHp), 18, 4);
      g.fill();""",
"""      g.fillColor = C(252, 104, 61);
      g.roundRect(bx2, by2, bw * (w.boss.hp / w.boss.maxHp), 18, 9);
      g.fill();""")

io.open(P, "w", encoding="utf-8-sig", newline="\n").write(s)
print("hud patched")
