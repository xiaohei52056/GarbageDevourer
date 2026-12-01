const http = require('http');
const fs = require('fs');
const path = require('path');

const OUT = 'D:\\vibe coding\\垃圾吞噬者\\截图\\v7';
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v7-level.html';
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });

const S = [
  ['01_目标面板', '(()=>{__V7.reset();const g=__V7.G;g.players[0].x=520;g.players[0].y=470;__V7.step(30);})()'],
  ['02_目标完成横幅', '(()=>{__V7.reset();const g=__V7.G;g.stats.bricks=2;g.players[0].x=640;g.players[0].y=560;__V7.step(6);})()'],
  ['03_二阶段目标', '(()=>{__V7.reset();const g=__V7.G;g.level.phase=3;g.boss.hp=520;g.boss.phase=2;g.players[0].x=1200;g.players[0].y=430;__V7.spawnMinion();__V7.spawnMinion();__V7.step(20);})()'],
  ['04_通关结算', '(()=>{__V7.reset();const g=__V7.G;g.level.time=147;g.stats.kills=7;g.stats.bricks=9;g.stats.feed=4;g.stats.wrong=1;g.stats.hurt=2;g.level.phase=4;__V7.winTest();__V7.step(2);})()'],
  ['05_失败结算', '(()=>{__V7.reset();const g=__V7.G;g.level.time=212;g.stats.kills=2;g.stats.bricks=3;g.stats.feed=1;g.stats.hurt=6;g.level.phase=2;__V7.loseTest();__V7.step(2);})()'],
];

(async () => {
  const list = await get('http://127.0.0.1:9340/json/list');
  const page = list.find((t) => t.type === 'page');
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
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 250));
    const r = await send('Runtime.evaluate', { expression: '!!window.__V7', returnByValue: true });
    if (r && r.result && r.result.value) break;
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, expr] of S) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r && r.exceptionDetails) errs.push(name + ': ' + r.exceptionDetails.text);
    await new Promise((rr) => setTimeout(rr, 200));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const f = path.join(OUT, 'v7_' + name + '.png');
      fs.writeFileSync(f, Buffer.from(shot.data, 'base64'));
      const st = await send('Runtime.evaluate', {
        expression: 'JSON.stringify({phase:__V7.G.level.phase,time:Math.round(__V7.G.level.time),over:__V7.G.over,win:__V7.G.win,grade:__V7.G.level.grade,bricks:__V7.G.stats.bricks})',
        returnByValue: true,
      });
      console.log('ok ' + name + ' ' + fs.statSync(f).size + '  ' + (st.result ? st.result.value : ''));
    } else console.log('fail ' + name);
  }
  console.log('errors:', errs.length ? errs.join('\n') : 'none');
  ws.close(); process.exit(0);
})();
