/**
 * 程序化音效：不依赖任何音频资源，直接用 WebAudio 合成。
 * 目标平台是浏览器 / TapTap H5，所以够用；将来接真音频资源时只要换掉 play() 内部实现。
 *
 * 浏览器要求"用户手势"之后才能出声，所以第一次按键/点击时调 resume()。
 */

type Ctx = any;

const NOISE_LEN = 0.5;

export class SfxV8 {
  private ctx: Ctx = null;
  private master: Ctx = null;
  private noiseBuf: Ctx = null;
  muted = false;

  private ensure(): Ctx {
    if (this.ctx) return this.ctx;
    const g: any = globalThis as any;
    const AC = g.AudioContext || g.webkitAudioContext;
    if (!AC) return null;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.32;
      this.master.connect(this.ctx.destination);
    } catch (e) {
      this.ctx = null;
      this.master = null;
    }
    return this.ctx;
  }

  resume() {
    const c = this.ensure();
    if (c && c.state === 'suspended') { try { c.resume(); } catch (e) { /* 忽略 */ } }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  /** 单音：type 波形，f0→f1 扫频，dur 秒 */
  private tone(type: string, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.012, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  }

  /** 噪声：撞地、砸地、冲刺这类"摩擦感" */
  private noise(dur: number, vol: number, freq = 900, q = 1) {
    const c = this.ctx;
    if (!c) return;
    if (!this.noiseBuf) {
      const n = Math.floor(c.sampleRate * NOISE_LEN);
      const buf = c.createBuffer(1, n, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = buf;
    }
    const t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = freq;
    bp.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    src.start(t); src.stop(t + dur);
  }

  /** 事件名 → 音色。名字与 World 里 emit 的 sfx 一致 */
  play(name: string) {
    if (this.muted) return;
    if (!this.ensure()) return;
    if (this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { /* 忽略 */ } }
    switch (name) {
      case 'press':     this.tone('square', 200, 110, 0.13, 0.16); break;
      case 'spit':      this.tone('triangle', 560, 300, 0.1, 0.16); break;
      case 'feed':      this.tone('sine', 300, 760, 0.18, 0.2); this.tone('square', 600, 900, 0.08, 0.08, 0.06); break;
      case 'wrong':     this.tone('sawtooth', 190, 80, 0.28, 0.2); this.noise(0.16, 0.1, 400); break;
      case 'slam':      this.noise(0.3, 0.26, 260, 0.7); this.tone('sine', 90, 45, 0.3, 0.2); break;
      case 'charge':    this.tone('sawtooth', 110, 420, 0.45, 0.12); break;
      case 'kill':      this.tone('square', 720, 180, 0.12, 0.14); this.noise(0.1, 0.1, 1400); break;
      case 'land':      this.tone('square', 170, 150, 0.07, 0.12); break;
      case 'plate':     this.tone('sine', 440, 880, 0.14, 0.16); this.tone('sine', 660, 990, 0.14, 0.1, 0.07); break;
      case 'objective': this.tone('sine', 660, 660, 0.1, 0.14); this.tone('sine', 990, 990, 0.16, 0.14, 0.1); break;
      case 'recall':    this.tone('sine', 900, 380, 0.16, 0.14); break;
      case 'spawn':     this.noise(0.18, 0.1, 600, 1.2); break;
      case 'column':    this.noise(0.09, 0.14, 1100); break;
      case 'dash':      this.noise(0.16, 0.16, 1600, 0.8); this.tone('sine', 300, 700, 0.14, 0.08); break;
      case 'magnet':    this.tone('sine', 190, 620, 0.32, 0.14); this.tone('sine', 380, 1240, 0.3, 0.06, 0.05); break;
      case 'guard':     this.tone('triangle', 520, 520, 0.22, 0.14); break;
      case 'hurt':      this.tone('sawtooth', 150, 90, 0.22, 0.18); this.noise(0.12, 0.1, 300); break;
      default: break;
    }
  }
}
