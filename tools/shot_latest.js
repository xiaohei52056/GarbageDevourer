// 打开最新构建版，按节奏截多帧（标题 / 开局 / 游玩中 / 稍后状态）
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
    if (m.method === 'Runtime.consoleAPICalled') {
      const t = (m.params.args || []).map(a => a.value !== undefined ? a.value : (a.description || a.type)).join(' ');
      logs.push(m.params.type + ': ' + t);
    }
    if (m.method === 'Runtime.exceptionThrown') logs.push('EXC: ' + JSON.stringify(m.params.exceptionDetails.text));
  };
  await new Promise(r => (ws.onopen = r));
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1400, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL + '?t=' + Date.now() });
  await sleep(42000);

  const shot = async name => {
    const s = await send('Page.captureScreenshot', { format: 'png' });
    if (!s.data) { console.log('NO_SHOT', name); return; }
    fs.writeFileSync(path.join(OUTDIR, name), Buffer.from(s.data, 'base64'));
    console.log('SAVED', name);
  };

  const key = (type, code, keyCode, text) => send('Input.dispatchKeyEvent', {
    type, code, key: code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, text,
  });
  const tap = async (code, kc, txt) => { await key('keyDown', code, kc, txt); await key('keyUp', code, kc, ''); };

  await shot('00_标题页.png');

  // 开始游戏
  await tap('Space', 32, ' ');
  await sleep(1500);
  await tap('Space', 32, ' ');
  await sleep(5000);
  await shot('01_开局.png');

  // 走位，进入"正在玩"的状态
  await key('keyDown', 'KeyD', 68, 'd');
  await sleep(900);
  await key('keyUp', 'KeyD', 68, '');
  await sleep(1500);
  await shot('02_游玩中.png');

  await key('keyDown', 'KeyS', 83, 's');
  await sleep(800);
  await key('keyUp', 'KeyS', 83, '');
  await sleep(5000);
  await shot('03_五秒后.png');

  await sleep(6000);
  await shot('04_再六秒.png');

  console.log('LOGS:\n' + logs.slice(0, 60).join('\n'));
  ws.close();
  process.exit(0);
})();


