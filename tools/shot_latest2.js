// 打开最新构建版，等画面真正渲染出来再截多帧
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
  const logs = [];
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      logs.push('ERR: ' + (m.params.args || []).map(a => a.value || a.description || a.type).join(' '));
    }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + JSON.stringify(m.params.exceptionDetails.text));
  };
  await new Promise(r => (ws.onopen = r));
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Network.clearBrowserCache');
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL + '?t=' + Date.now() });

  const grab = async () => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    return s.data ? Buffer.from(s.data, 'base64') : null;
  };
  const waitRender = async (maxSec = 150, minBytes = 25000) => {
    for (let i = 0; i < maxSec / 2; i++) {
      await sleep(2000);
      const buf = await grab();
      if (buf && buf.length > minBytes) return buf;
    }
    return null;
  };

  let buf = await waitRender();
  if (!buf) { console.log('RENDER_TIMEOUT'); process.exit(2); }
  fs.writeFileSync(path.join(OUTDIR, '00_标题页.png'), buf);
  console.log('SAVED 00_标题页.png', buf.length);

  const key = (type, code, keyCode, text) => send('Input.dispatchKeyEvent', {
    type, code, key: code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, text,
  });
  const tap = async (code, kc, txt) => { await key('keyDown', code, kc, txt); await key('keyUp', code, kc, ''); };

  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 700, y: 420, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 700, y: 420, button: 'left', clickCount: 1 });
  await sleep(600);
  await tap('Space', 32, ' ');
  await sleep(1200);
  await tap('Space', 32, ' ');
  await sleep(4000);
  buf = await grab(); fs.writeFileSync(path.join(OUTDIR, '01_开局.png'), buf); console.log('SAVED 01', buf.length);

  await key('keyDown', 'KeyD', 68, 'd');
  await sleep(1100);
  await key('keyUp', 'KeyD', 68, '');
  await sleep(1500);
  buf = await grab(); fs.writeFileSync(path.join(OUTDIR, '02_游玩中.png'), buf); console.log('SAVED 02', buf.length);

  await key('keyDown', 'KeyS', 83, 's');
  await sleep(700);
  await key('keyUp', 'KeyS', 83, '');
  await sleep(4000);
  buf = await grab(); fs.writeFileSync(path.join(OUTDIR, '03_四秒后.png'), buf); console.log('SAVED 03', buf.length);

  await sleep(7000);
  buf = await grab(); fs.writeFileSync(path.join(OUTDIR, '04_再七秒.png'), buf); console.log('SAVED 04', buf.length);

  console.log('LOGS:\n' + logs.slice(0, 40).join('\n'));
  ws.close();
  process.exit(0);
})();

