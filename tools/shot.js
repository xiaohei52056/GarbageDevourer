/**
 * 用 CDP 驱动无头 Chrome 截图（不依赖 puppeteer / playwright）。
 * 用法：node tools/shot.js <url> <输出png> [最多等待毫秒]
 * 会打印页面里的 console 报错，方便判断是渲染问题还是逻辑问题。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const URL_ = process.argv[2];
const OUT = process.argv[3];
const MAX_WAIT = Number(process.argv[4] || 12000);

const get = (u) => new Promise((res, rej) => {
  http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
});

(async () => {
  let list = [];
  for (let i = 0; i < 40; i++) {
    try { list = await get('http://127.0.0.1:9333/json/list'); if (list.length) break; } catch (e) { /* chrome still starting */ }
    await new Promise((r) => setTimeout(r, 250));
  }
  const page = list.find((t) => t.type === 'page');
  if (!page) { console.error('no page target'); process.exit(1); }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const logs = [];
  const send = (method, params) => new Promise((res) => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg.result); pending.delete(msg.id); return; }
    if (msg.method === 'Runtime.consoleAPICalled') {
      const t = msg.params.type;
      const txt = (msg.params.args || []).map((a) => a.value !== undefined ? a.value : a.description).join(' ');
      logs.push('[' + t + '] ' + txt);
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      const d = msg.params.exceptionDetails;
      logs.push('[EXCEPTION] ' + (d.exception && d.exception.description || d.text));
    }
    if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
      logs.push('[LOG] ' + msg.params.entry.text);
    }
  };

  await new Promise((r) => (ws.onopen = r));
  await send('Runtime.enable');
  await send('Log.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1334, height: 750, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL_ });

  const t0 = Date.now();
  let state = '';
  while (Date.now() - t0 < MAX_WAIT) {
    await new Promise((r) => setTimeout(r, 400));
    const r = await send('Runtime.evaluate', {
      expression: "(function(){var j=window.__junk;return j&&j.game? (j.game.state+':'+j.game.garbage.length+':'+Math.round(j.game.player.x)) : 'booting';})()",
      returnByValue: true,
    });
    state = r && r.result && r.result.value;
    if (state && state !== 'booting') break;
  }
  await new Promise((r) => setTimeout(r, 900));

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (!shot || !shot.data) { console.error('screenshot failed'); process.exit(2); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
  console.log('state=' + state + '  bytes=' + fs.statSync(OUT).size);
  if (logs.length) console.log('--- console ---\n' + logs.slice(-25).join('\n'));
  ws.close();
  process.exit(0);
})();
