// 阶段2/3 验收截图：用 __v8 调试接口驱动（不改机制），覆盖三主题大地图 + 纵向镜头 + Boss 区
const fs = require('fs');
const http = require('http');
const path = require('path');
const PORT = 9222;
const OUTDIR = process.argv[2] || 'D:\\vibe coding\\垃圾吞噬者\\截图\\ref_style2';
const URL = process.argv[3] || 'http://127.0.0.1:8899/index.html';
function get(p) { return new Promise((res, rej) => { http.get({ host: '127.0.0.1', port: PORT, path: p }, r => { let d = ''; r.on('data', c => d += c); r.on('end', () => res(d)); }).on('error', rej); }); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  fs.mkdirSync(OUTDIR, { recursive: true });
  let tabs = [];
  for (let i = 0; i < 30; i++) { try { tabs = JSON.parse(await get('/json')); if (tabs.length) break; } catch (e) {} await sleep(500); }
  const page = tabs.find(t => t.type === 'page');
  if (!page) { console.log('NO_PAGE'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map(); const errs = [];
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); } if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push((m.params.args || []).map(a => a.value || a.description || a.type).join(' ')); };
  await new Promise(r => (ws.onopen = r));
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
  await send('Network.enable'); await send('Network.setCacheDisabled', { cacheDisabled: true }); await send('Network.clearBrowserCache');
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1334, height: 750, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL + '?t=' + Date.now() });
  const grab = async () => { const s = await send('Page.captureScreenshot', { format: 'png' }); return s.data ? Buffer.from(s.data, 'base64') : null; };
  const save = async (name) => { const b = await grab(); if (b) { fs.writeFileSync(path.join(OUTDIR, name), b); console.log('SAVED', name, b.length); } };
  const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true }); return r && r.result ? r.result.value : undefined; };
  const waitRender = async () => { for (let i = 0; i < 60; i++) { await sleep(1500); const b = await grab(); if (b && b.length > 25000) return b; } return null; };
  if (!await waitRender()) { console.log('RENDER_TIMEOUT'); process.exit(2); }
  await save('00_标题页.png');
  const step = n => ev(`__v8.step(${n})`);
  const key = (type, code, kc, text) => send('Input.dispatchKeyEvent', { type, code, key: code, windowsVirtualKeyCode: kc, nativeVirtualKeyCode: kc, text });
  const hold = async (code, kc, txt, ms) => { await key('keyDown', code, kc, txt); await sleep(ms); await key('keyUp', code, kc, ''); };
  // 关1 街道
  await ev('__v8.start(0)'); await sleep(900);
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 667, y: 400, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 667, y: 400, button: 'left', clickCount: 1 });
  await sleep(300);
  await save('01_街道开局.png');
  await hold('KeyD', 68, 'd', 1600); await sleep(700); await save('02_街道中段.png');
  await hold('KeyS', 83, 's', 900); await sleep(700); await save('03_纵向下移.png');
  await hold('KeyW', 87, 'w', 1700); await sleep(700); await save('04_纵向上移.png');
  await hold('KeyD', 68, 'd', 2600); await sleep(700); await save('05_压板闸门.png');
  // 关1 Boss 区（直接摆位验收视觉）
  await ev(`(()=>{const w=__v8.world;w.level.lock=true;w.level.phase=3;w.player.x=2300;w.player.y=550;w.boss.x=2600;w.boss.y=550;})()`);
  await sleep(1000); await save('06_街道Boss区.png');
  // 关2 楼宇
  await ev('__v8.start(1)'); await sleep(900); await save('07_楼宇开局.png');
  await hold('KeyD', 68, 'd', 1800); await sleep(700); await save('08_楼宇中段.png');
  await ev(`(()=>{const w=__v8.world;w.level.lock=true;w.level.phase=3;w.player.x=2500;w.player.y=600;w.boss.x=2850;w.boss.y=600;})()`);
  await sleep(1000); await save('09_楼宇Boss区.png');
  // 关3 车辆坟场
  await ev('__v8.start(2)'); await sleep(900); await save('10_坟场开局.png');
  await hold('KeyD', 68, 'd', 1800); await sleep(700); await save('11_坟场中段.png');
  await ev(`(()=>{const w=__v8.world;w.level.lock=true;w.level.phase=3;w.player.x=3150;w.player.y=650;w.boss.x=3500;w.boss.y=650;})()`);
  await sleep(1000); await save('12_坟场Boss区.png');
  console.log('ERRS:', errs.slice(0, 10).join(' | '));
  ws.close(); process.exit(0);
})();
