const fs = require("fs");
const p = "game/assets/scripts/view/RendererV8.ts";
let s = fs.readFileSync(p, "utf8");
if (s.endsWith("  }\n}\n}\n")) s = s.slice(0, -2);
fs.writeFileSync(p, s, "utf8");
console.log("tail=" + JSON.stringify(s.slice(-12)));
