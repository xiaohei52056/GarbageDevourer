/**
 * v4-2p-feel.html 截图（CDP）。用法：node tools/shotv4.js <输出目录>
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || 'D:\\vibe coding\\垃圾吞噬者\\截图\\v4';
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v4-2p-feel.html';

// 每个场景都用 IIFE 包起来，避免和页面里的全局 let G 冲突
const S = [
  ['01_双人开局', '(()=>{__V4.reset();__V4.step(50);})()'],
  ['02_压实中', '(()=>{__V4.reset();const g=__V4.G;g.players[0].belly.metal=3;g.players[1].belly.plastic=3;__V4.step(52);})()'],
  ['03_接力', '(()=>{__V4.reset();const g=__V4.G;g.players[0].x=380;g.players[0].y=380;g.players[1].x=540;g.players[1].y=380;g.players[0].rack=["metal"];g.players[0].facing=0;__V4.step(2);__V4.spit("p1");__V4.step(8);})()'],
  ['04_喂齿轮', '(()=>{__V4.reset();const g=__V4.G;g.players[0].x=1300;g.players[0].y=380;g.players[1].x=1390;g.players[1].y=300;g.boss.open=true;g.boss.timer=8;__V4.feedMat("metal");__V4.step(14);})()'],
  ['05_砖压压板', '(()=>{__V4.reset();const g=__V4.G;g.bricks.push({x:760,y:505,mat:"metal",r:26,born:0});g.players[0].x=560;g.players[0].y=560;g.players[1].x=660;g.players[1].y=620;__V4.step(30);})()'],
];

const get = (u) => new Promise((res, rej) => {
  http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
});

(async () => {
  let list = [];
  for (let i = 0; i < 30; i++) {
    try { list = await get('http://127.0.0.1:9335/json/list'); if (list.length) break; } catch (e) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  const page = list.find((t) => t.type === 'page');
  if (!page) { console.error('no page'); process.exit(1); }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(); const errs = [];
  const send = (m, p) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method: m, params: p || {} })); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
  };
  await new Promise((r) => (ws.onopen = r));
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1334, height: 750, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 300));
    const r = await send('Runtime.evaluate', { expression: '!!window.__V4', returnByValue: true });
    if (r && r.result && r.result.value) break;
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, expr] of S) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r && r.exceptionDetails) errs.push(name + ': ' + r.exceptionDetails.text + ' ' + ((r.exceptionDetails.exception || {}).description || ''));
    await new Promise((rr) => setTimeout(rr, 240));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const f = path.join(OUT, 'v4_' + name + '.png');
      fs.writeFileSync(f, Buffer.from(shot.data, 'base64'));
      const st = await send('Runtime.evaluate', {
        expression: 'JSON.stringify({p1:__V4.G.players[0].rack.length,p2:__V4.G.players[1].rack.length,gear:__V4.G.boss.gear,relay:__V4.G.stats.relay,plate:__V4.G.plate.on})',
        returnByValue: true,
      });
      console.log('ok ' + name + ' ' + fs.statSync(f).size + '  ' + (st.result ? st.result.value : ''));
    } else console.log('fail ' + name);
  }
  if (errs.length) console.log('--- errors ---\n' + errs.join('\n'));
  ws.close(); process.exit(0);
})();
