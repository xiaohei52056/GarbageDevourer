const fs = require("fs");
const p = "game/assets/scripts/view/RendererV8.ts";
let s = fs.readFileSync(p, "utf8");

// 1) 把误插到 C() 里的整段挖出来
const startMark = "  /** 触屏：左下摇杆";
const endMark = "    this.label(0, -192, 'M 静音　　F1 帧耗时', 13, C(110, 126, 136));\n  }\n}\n";
const i0 = s.indexOf(startMark);
const i1 = s.indexOf(endMark);
if (i0 < 0 || i1 < 0) throw new Error("markers not found");
const block = s.slice(i0, i1 + endMark.length);
s = s.slice(0, i0) + s.slice(i1 + endMark.length);

// 2) 复原被切断的 C()
s = s.replace("  if (!c) { c = new Color(r, g, b, a); CMAP.set(k, c); \n", "  if (!c) { c = new Color(r, g, b, a); CMAP.set(k, c); }\n");

// 3) 把这段（去掉结尾的类闭合括号）接到文件最后、类闭合括号之前
const blockClean = block.replace(/\}\n$/, "}\n");
const lastBrace = s.lastIndexOf("}\n");
s = s.slice(0, lastBrace) + blockClean + s.slice(lastBrace);

fs.writeFileSync(p, s, "utf8");
console.log("repaired, len=" + s.length);
