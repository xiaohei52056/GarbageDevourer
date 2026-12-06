/**
 * V8 启动器：直接跑 core/v8/World，不再依赖 config/*.json 与 V2 的 Game。
 * 场景里只需要一个挂 Boot 的空节点（保持原有 uuid），其余全代码生成。
 *
 * 键位（PC）：WASD/方向键 移动　J 吐砖　L 冲刺　K 磁吸　E 护盾　R 重开
 */
import {
  _decorator, Component, EventKeyboard, EventTouch, Input, input, KeyCode,
  Label, Layers, Node, ResolutionPolicy, UITransform, view,
} from 'cc';
import { World } from './core/v8/World';
import { RendererV8 } from './view/RendererV8';
import { Renderer3D } from './view/Renderer3D';
import { GameEvent, LEVELS } from './core/v8/Types';
import { SfxV8 } from './audio/SfxV8';

const { ccclass } = _decorator;

const DESIGN_W = 1334;
const DESIGN_H = 750;

@ccclass('Boot')
export class Boot extends Component {
  private world: World | null = null;
  private renderer: RendererV8 | null = null;
  private renderer3D: Renderer3D | null = null;
  private tips: Node | null = null;
  private sfx = new SfxV8();
  /** false = 停在开始界面 */
  private started = false;
  private levelIdx = 0;

  private keys = new Set<number>();
  private joyId = -1;
  private joyStart = { x: 0, y: 0 };
  private joyAxis = { x: 0, y: 0 };

  /** 表现层的时间缩放：顿帧冻结、慢放 0.34× */
  private hitstop = 0;
  private slow = 0;
  private freeze = 0;

  start() {
    view.setDesignResolutionSize(DESIGN_W, DESIGN_H, ResolutionPolicy.FIXED_HEIGHT);
    const canvas = this.node.parent;
    if (canvas) {
      const ut = canvas.getComponent(UITransform);
      if (ut && ut.contentSize.width < 10) ut.setContentSize(DESIGN_W, DESIGN_H);
    }

    try {
      this.world = new World((Date.now() & 0xffff) || 7);
      this.renderer = new RendererV8(this.node, this.world);
    } catch (e: any) {
      this.showTips('初始化失败：' + (e && e.message ? e.message : e));
      return;
    }
    // 3D 城市开放场景；若 3D 初始化失败自动回退 2D 平涂
    try {
      this.renderer3D = new Renderer3D(this.node, this.world);
      if (this.renderer) this.renderer.hudOnly = true;
    } catch (e: any) {
      this.renderer3D = null;
      if (this.renderer) this.renderer.hudOnly = false;
      (globalThis as any).__err3d = String((e && e.message) || e);
      console.error('[Renderer3D init fail]', e);
    }
    if (this.renderer3D && this.renderer) this.renderer.hudOnly = true;
    this.bindInput();
    this.exposeDebug();
    if (this.renderer) this.renderer.titleMode = true;
    this.applyScenario();
  }

  private showTips(txt: string) {
    if (!this.tips) {
      const nd = new Node('Tips');
      nd.layer = Layers.Enum.UI_2D;
      this.node.addChild(nd);
      const lb = nd.addComponent(Label);
      lb.fontSize = 20;
      lb.lineHeight = 28;
      this.tips = nd;
    }
    const lb = this.tips.getComponent(Label)!;
    lb.string = txt;
    this.tips.active = true;
  }

  // ------------------------------------------------------------ 输入
  private bindInput() {
    input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
  }

  onDestroy() {
    input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
    input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
    input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
    input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
  }

  private toLocal(p: { x: number; y: number }): { x: number; y: number } {
    const vs = view.getVisibleSize();
    return { x: p.x - vs.width / 2, y: p.y - vs.height / 2 };
  }

  private onTouchStart(e: EventTouch) {
    const w = this.world;
    if (!w) return;
    const p = this.toLocal(e.getUILocation());
    const id = e.getID();

    if (!this.started) { this.startRun(); return; }
    if (w.over) { this.restart(); return; }

    // 左下摇杆热区
    if (p.x < -DESIGN_W / 2 + 220 && p.y < -DESIGN_H / 2 + 220) {
      this.joyId = id;
      this.joyStart = p;
      return;
    }
    // 右下三键：吐砖 / 冲刺 / 磁吸 / 护盾
    const bx = DESIGN_W / 2 - 100, by = -DESIGN_H / 2 + 100;
    if (Math.hypot(p.x - bx, p.y - by) < 62) { w.request('spit'); return; }
    if (Math.hypot(p.x - (bx - 150), p.y - by) < 56) { w.request('dash'); return; }
    if (Math.hypot(p.x - (bx - 150), p.y - (by + 130)) < 48) { w.request('magnet'); return; }
    if (Math.hypot(p.x - (bx - 40), p.y - (by + 150)) < 48) { w.request('guard'); return; }
  }

  private onTouchMove(e: EventTouch) {
    if (!this.world || e.getID() !== this.joyId) return;
    const p = this.toLocal(e.getUILocation());
    let dx = p.x - this.joyStart.x;
    let dy = p.y - this.joyStart.y;
    const len = Math.hypot(dx, dy);
    const max = 58;
    if (len > max) { dx = dx / len * max; dy = dy / len * max; }
    this.joyAxis.x = dx / max;
    this.joyAxis.y = -dy / max;
  }

  private onTouchEnd(e: EventTouch) {
    if (e.getID() !== this.joyId) return;
    this.joyId = -1;
    this.joyAxis.x = 0;
    this.joyAxis.y = 0;
  }

  private onKeyDown(e: EventKeyboard) {
    this.keys.add(e.keyCode);
    const w = this.world;
    if (!w) return;
    if (e.keyCode === KeyCode.SPACE || e.keyCode === KeyCode.ENTER) {
      if (!this.started) { this.startRun(0); return; }
      if (w.over && w.win && w.levelIdx + 1 < LEVELS.length) { this.startRun(w.levelIdx + 1); return; }
    }
    if (e.keyCode === KeyCode.KEY_M) {
      const m = this.sfx.toggleMute();
      if (this.renderer) { this.renderer.mutedUi = m; this.renderer.showToast(m ? '静音' : '声音已开'); }
      return;
    }
    if (e.keyCode === KeyCode.KEY_T) { this.toTitle(); return; }
    if (!this.started) return;
    if (e.keyCode === KeyCode.KEY_R) { this.restart(); return; }
    if (e.keyCode === KeyCode.KEY_J) { w.request('spit'); return; }
    if (e.keyCode === KeyCode.KEY_L) { w.request('dash'); return; }
    if (e.keyCode === KeyCode.KEY_K) { w.request('magnet'); return; }
    if (e.keyCode === KeyCode.KEY_E) { w.request('guard'); return; }
    if (e.keyCode === KeyCode.F1) { if (this.renderer) this.renderer.perfOn = !this.renderer.perfOn; return; }
  }

  private onKeyUp(e: EventKeyboard) {
    this.keys.delete(e.keyCode);
  }

  private keyAxis(): { x: number; y: number } {
    let x = 0, y = 0;
    const k = this.keys;
    if (k.has(KeyCode.KEY_A) || k.has(KeyCode.ARROW_LEFT)) x -= 1;
    if (k.has(KeyCode.KEY_D) || k.has(KeyCode.ARROW_RIGHT)) x += 1;
    if (k.has(KeyCode.KEY_W) || k.has(KeyCode.ARROW_UP)) y -= 1;
    if (k.has(KeyCode.KEY_S) || k.has(KeyCode.ARROW_DOWN)) y += 1;
    return { x, y };
  }

  // ------------------------------------------------------------ 主循环
  update(dt: number) {
    const w = this.world;
    const r = this.renderer;
    if (!w || !r) return;
    const step = Math.min(dt, 1 / 20);

    // 开始界面：逻辑不跑，只出画
    if (!this.started) { r.render(step); if (this.renderer3D) this.renderer3D.render(step); return; }

    // 顿帧：逻辑冻结，表现继续
    if (this.hitstop > 0) { this.hitstop -= step; r.render(step); if (this.renderer3D) this.renderer3D.render(step); return; }

    const ka = this.keyAxis();
    if (ka.x || ka.y) {
      const len = Math.hypot(ka.x, ka.y);
      w.setMove(ka.x / len, ka.y / len);
    } else {
      w.setMove(this.joyAxis.x, this.joyAxis.y);
    }

    let scale = 1;
    if (this.slow > 0) { this.slow -= step; scale = 0.34; }
    w.step(step * scale);
    this.consume(w.drainEvents());
    r.render(step); if (this.renderer3D) this.renderer3D.render(step);
  }

  private consume(evs: GameEvent[]) {
    const r = this.renderer;
    if (!r) return;
    for (const e of evs) {
      if (e.type === 'sfx') this.sfx.play(e.name || '');
      else if (e.type === 'hitstop') this.hitstop = Math.max(this.hitstop, e.t || 0.04);
      else if (e.type === 'slowmo') this.slow = Math.max(this.slow, e.t || 0.2);
      r.onEvent(e);
    }
  }

  /** 开始界面 → 开局（idx 指定从第几关开始） */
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
  }

  /** 回标题 */
  private toTitle() {
    const r = this.renderer;
    if (!r) return;
    this.started = false;
    r.titleMode = true;
    r.camX = 0;
  }

  private restart() {
    const w = this.world;
    if (!w) return;
    w.loadLevel(this.levelIdx, (Date.now() & 0xffff) || 7);
    this.hitstop = 0;
    this.slow = 0;
    if (this.renderer) { this.renderer.camX = 0; this.renderer.rebuildStatic(); }
  }

  /** 截图/QA 场景：#spit 吐砖、#hall 大厅、#boss 阶段 2、#over 结算 */
  private applyScenario() {
    const w = this.world;
    if (!w) return;
    const loc = (globalThis as any).location;
    const hash: string = (loc && loc.hash) || '';
    if (!hash) return;
    if (hash.indexOf('perf') >= 0 && this.renderer) this.renderer.perfOn = true;
    const scen = ['spit', 'hall', 'boss', 'over'].some((k) => hash.indexOf(k) >= 0);
    if (!scen) return;
    this.started = true;
    if (this.renderer) this.renderer.titleMode = false;
    // hall/boss/over 这几个截图场景的坐标是按第 2 关（2400 宽）写的
    if (hash.indexOf('hall') >= 0 || hash.indexOf('boss') >= 0 || hash.indexOf('over') >= 0) {
      w.loadLevel(1, 7);
      if (this.renderer) this.renderer.rebuildStatic();
    }
    const run = (n: number) => { for (let i = 0; i < n; i++) this.update(1 / 60); };
    if (hash.indexOf('spit') >= 0) {
      w.player.rack.push('metal', 'paper');
      run(20);
    } else if (hash.indexOf('hall') >= 0) {
      w.player.x = 1600; w.player.y = 420;
      w.stats.bricks = 2;
      w.level.phase = 3;
      run(40);
    } else if (hash.indexOf('boss') >= 0) {
      w.level.lock = true; w.level.phase = 3;
      w.player.x = 1700; w.player.y = 420;
      w.boss.x = 2050; w.boss.y = 420;
      w.boss.mode = 'windupSlam';
      w.boss.tele = { x: 1700, y: 420, r: 150, t: 0.6 };
      run(10);
    } else if (hash.indexOf('over') >= 0) {
      w.stats.bricks = 4; w.stats.feed = 3; w.stats.kills = 5; w.stats.hurt = 2;
      w.level.time = 96;
      w.damageBoss(9999, 2100, 400, '');
      run(4);
    }
  }

  // ------------------------------------------------------------ 调试钩子
  private exposeDebug() {
    const self = this;
    const w: any = globalThis as any;
    w.__v8 = {
      get world() { return self.world; },
      get renderer() { return self.renderer; },
      step(n: number, dt = 1 / 60) { for (let i = 0; i < n; i++) self.update(dt); },
      axis(x: number, y: number) { const g = self.world; if (g) g.setMove(x, y); },
      key(code: string, down: boolean) {
        const g = self.world;
        if (!g) return;
        if (!down) return;
        if (code === 'KeyJ') g.request('spit');
        if (code === 'KeyL') g.request('dash');
        if (code === 'KeyK') g.request('magnet');
        if (code === 'KeyE') g.request('guard');
      },
      start(idx = 0) { self.startRun(idx); },
      title() { self.toTitle(); },
      get started() { return self.started; },
      restart() { self.restart(); },
    };
  }
}
