const fs = require("fs");
const p = "game/assets/scripts/Boot.ts";
let s = fs.readFileSync(p, "utf8");
const rep = (a, b) => { if (!s.includes(a)) throw new Error("miss: " + a.slice(0, 70)); s = s.replace(a, b); };

rep(`import { GameEvent } from './core/v8/Types';`,
    `import { GameEvent, LEVELS } from './core/v8/Types';`);

rep(`  private started = false;`,
    `  private started = false;
  private levelIdx = 0;`);

rep(`    if (e.keyCode === KeyCode.SPACE || e.keyCode === KeyCode.ENTER) {
      if (!this.started) { this.startRun(); return; }
    }`,
`    if (e.keyCode === KeyCode.SPACE || e.keyCode === KeyCode.ENTER) {
      if (!this.started) { this.startRun(0); return; }
      if (w.over && w.win && w.levelIdx + 1 < LEVELS.length) { this.startRun(w.levelIdx + 1); return; }
    }`);

rep(`  /** 开始界面 → 开局 */
  private startRun() {
    const w = this.world;
    const r = this.renderer;
    if (!w || !r) return;
    this.sfx.resume();
    this.started = true;
    r.titleMode = false;
    r.camX = 0;
    this.hitstop = 0;
    this.slow = 0;
    w.reset((Date.now() & 0xffff) || 7);
    this.sfx.play('objective');
  }`,
`  /** 开始界面 → 开局（idx 指定从第几关开始） */
  private startRun(idx = 0) {
    const w = this.world;
    const r = this.renderer;
    if (!w || !r) return;
    this.sfx.resume();
    this.started = true;
    this.levelIdx = idx;
    r.titleMode = false;
    r.camX = 0;
    this.hitstop = 0;
    this.slow = 0;
    w.loadLevel(idx, (Date.now() & 0xffff) || 7);
    r.rebuildStatic();
    this.sfx.play('objective');
  }`);

rep(`    w.reset((Date.now() & 0xffff) || 7);
    this.hitstop = 0;
    this.slow = 0;
    if (this.renderer) this.renderer.camX = 0;`,
`    w.loadLevel(this.levelIdx, (Date.now() & 0xffff) || 7);
    this.hitstop = 0;
    this.slow = 0;
    if (this.renderer) { this.renderer.camX = 0; this.renderer.rebuildStatic(); }`);

rep(`      start() { self.startRun(); },`, `      start(idx = 0) { self.startRun(idx); },`);
fs.writeFileSync(p, s, "utf8");
console.log("boot patched");
