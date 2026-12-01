const http = require('http');
const fs = require('fs');
const path = require('path');

const OUT = 'D:\\vibe coding\\垃圾吞噬者\\截图\\v8';
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v8-level-space.html';
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });

const S = [
  ['01_废料场', '(()=>{__V8.reset();const g=__V8.G;g.players[0].x=340;g.players[0].y=420;__V8.step(24);})()'],
  ['02_闸门区', '(()=>{__V8.reset();const g=__V8.G;g.players[0].x=860;g.players[0].y=470;g.stats.bricks=2;g.plate.on=true;__V8.step(16);})()'],
  ['03_大厅锁场', '(()=>{__V8.reset();const g=__V8.G;g.stats.bricks=3;g.level.phase=2;g.players[0].x=1490;g.players[0].y=430;__V8.key("KeyD",true);__V8.step(40);__V8.key("KeyD",false);__V8.step(6);})()'],
  ['04_撞柱硬直', '(()=>{__V8.reset();const g=__V8.G;g.level.lock=true;g.level.phase=3;g.players[0].x=1900;g.players[0].y=400;g.boss.x=2060;g.boss.y=250;g.boss.mode="charge";g.boss.modeT=.6;g.boss.chargeDir=Math.atan2(220-250,1780-2060);__V8.step(30);})()'],
  ['05_打赢结算', '(()=>{__V8.reset();const g=__V8.G;g.level.lock=true;g.level.phase=3;g.level.time=158;g.stats.kills=6;g.stats.bricks=8;g.stats.feed=3;g.stats.wrong=1;g.stats.hurt=3;__V8.winTest();__V8.step(2);})()'],
];

(async () => {
  const list = await get('http://127.0.0.1:9342/json/list');
  const page = list.find((t) => t.type === 'page');
  if (!page) { console.log('no page'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map(); const errs = [];
  const send = (m, p) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method: m, params: p || {} })); });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errs.push((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text);
  };
  await new Promise((r) => (ws.onopen = r));
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1334, height: 750, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 24; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const r = await send('Runtime.evaluate', { expression: '!!window.__V8', returnByValue: true });
    if (r && r.result && r.result.value) break;
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, expr] of S) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r && r.exceptionDetails) errs.push(name + ': ' + r.exceptionDetails.text);
    await new Promise((rr) => setTimeout(rr, 180));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const f = path.join(OUT, 'v8_' + name + '.png');
      fs.writeFileSync(f, Buffer.from(shot.data, 'base64'));
      const st = await send('Runtime.evaluate', {
        expression: 'JSON.stringify({phase:__V8.G.level.phase,lock:__V8.G.level.lock,px:Math.round(__V8.G.players[0].x),bossMode:__V8.G.boss.mode,over:__V8.G.over,grade:__V8.G.level.grade})',
        returnByValue: true,
      });
      console.log('ok ' + name + ' ' + fs.statSync(f).size + '  ' + (st.result ? st.result.value : ''));
    } else console.log('fail ' + name);
  }
  console.log('errors:', errs.length ? errs.slice(0, 4).join('\n') : 'none');
  ws.close(); process.exit(0);
})();
