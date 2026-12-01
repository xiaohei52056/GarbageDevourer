const http = require('http');
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v5-skills-boss.html';
(async () => {
  const list = await get('http://127.0.0.1:9336/json/list');
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(); const errs = [];
  const send = (m, p) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method: m, params: p || {} })); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify(m.params.exceptionDetails).slice(0, 600));
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(JSON.stringify(m.params.args).slice(0, 300));
  };
  await new Promise((r) => (ws.onopen = r));
  await send('Runtime.enable'); await send('Page.enable');
  await send('Page.navigate', { url: URL_ });
  await new Promise((r) => setTimeout(r, 2500));
  const r = await send('Runtime.evaluate', {
    expression: '(()=>{const g=__V5.G;return JSON.stringify({cam:[Math.round(g.cam.x),Math.round(g.cam.y)],boss:[Math.round(g.boss.x),Math.round(g.boss.y),g.boss.mode],p0:[Math.round(g.players[0].x),Math.round(g.players[0].y)],fly:g.flying.length,over:g.over})})()',
    returnByValue: true,
  });
  console.log('state', r.result && r.result.value);
  console.log('errors', errs.length ? errs.join('\n') : 'none');
  ws.close(); process.exit(0);
})();
