// 按设计分辨率 1334x750 截取最新版本关键帧
const fs = require('fs');
const http = require('http');
const path = require('path');

const PORT = 9222;
const OUTDIR = process.argv[2] || 'D:\\vibe coding\\垃圾吞噬者\\截图\\latest';
const URL = process.argv[3] || 'http://127.0.0.1:8899/index.html';

function get(p) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port: PORT, path: p }, r => {
      let d = '';
      r.on('data', c => (d += c));
      r.on('end', () => res(d));
    }).on('error', rej);
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  fs.mkdirSync(OUTDIR, { recursive: true });
  let tabs = [];
  for (let i = 0; i < 30; i++) {
    try { tabs = JSON.parse(await get('/json')); if (tabs.length) break; } catch (e) {}
    await sleep(500);
  }
  const page = tabs.find(t => t.type === 'page');
  if (!page) { console.log('NO_PAGE'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pend = new Map();
  const errs = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      errs.push((m.params.args || []).map(a => a.value || a.description || a.type).join(' '));
    }
  };
  await new Promise(r => (ws.onopen = r));
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Network.clearBrowserCache');
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1334, height: 750, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL + '?t=' + Date.now() });

  const grab = async () => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    return s.data ? Buffer.from(s.data, 'base64') : null;
  };
  const save = (buf, name) => { fs.writeFileSync(path.join(OUTDIR, name), buf); console.log('SAVED', name, buf.length); };
  const waitRender = async (maxSec = 150) => {
    for (let i = 0; i < maxSec / 2; i++) {
      await sleep(2000);
      const buf = await grab();
      if (buf && buf.length > 25000) return buf;
    }
    return null;
  };
  const key = (type, code, keyCode, text) => send('Input.dispatchKeyEvent', {
    type, code, key: code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, text,
  });
  const tap = async (code, kc, txt) => { await key('keyDown', code, kc, txt); await key('keyUp', code, kc, ''); };
  const hold = async (code, kc, txt, ms) => { await key('keyDown', code, kc, txt); await sleep(ms); await key('keyUp', code, kc, ''); };

  let buf = await waitRender();
  if (!buf) { console.log('RENDER_TIMEOUT'); process.exit(2); }
  save(buf, '00_标题页.png');

  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 667, y: 400, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 667, y: 400, button: 'left', clickCount: 1 });
  await sleep(500);
  await tap('Space', 32, ' ');
  await sleep(4500);
  save(await grab(), '01_开局.png');

  await hold('KeyD', 68, 'd', 1200);
  await sleep(1200);
  save(await grab(), '02_走动中.png');

  await hold('KeyW', 87, 'w', 600);
  await tap('KeyK', 75, 'k'); // 磁吸
  await sleep(1200);
  save(await grab(), '03_磁吸.png');

  await tap('KeyL', 76, 'l'); // 冲刺
  await sleep(500);
  save(await grab(), '04_冲刺.png');

  await sleep(6000);
  save(await grab(), '05_六秒后.png');

  console.log('ERRS:', errs.slice(0, 10).join(' | '));
  ws.close();
  process.exit(0);
})();
