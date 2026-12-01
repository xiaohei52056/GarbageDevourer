const http = require('http');
const fs = require('fs');
const path = require('path');

const OUT = 'D:\\vibe coding\\垃圾吞噬者\\截图\\v6';
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v6-solo.html';
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });

(async () => {
  const list = await get('http://127.0.0.1:9339/json/list');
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
    const r = await send('Runtime.evaluate', { expression: '!!window.__V6', returnByValue: true });
    if (r && r.result && r.result.value) break;
  }

  // 场景 A：朝墙吐砖（砖会撞闸门落地），跑 180 帧看砖数量会不会失控
  const A = await send('Runtime.evaluate', {
    expression: `(()=>{__V6.reset();const g=__V6.G;const p=g.players[0];
      p.x=760;p.y=400;p.facing=0;
      for(let i=0;i<3;i++){p.rack.push('metal');p.cd=0;__V6.spit();}
      const t0=performance.now();__V6.step(180);
      return JSON.stringify({frames:180,bricks:g.bricks.length,flying:g.flying.length,ms:Math.round(performance.now()-t0)});})()`,
    returnByValue: true,
  });
  console.log('A 吐砖180帧:', A.result && A.result.value);
  let shot = await send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(OUT, 'v6_07_吐砖不卡死.png'), Buffer.from(shot.data, 'base64'));

  // 场景 B：朝空地吐，砖落地后数量应稳定
  const B = await send('Runtime.evaluate', {
    expression: `(()=>{__V6.reset();const g=__V6.G;const p=g.players[0];
      p.x=700;p.y=660;p.facing=-1.57;
      for(let i=0;i<4;i++){p.rack.push('metal');p.cd=0;__V6.spit();__V6.step(30);}
      const before=g.bricks.length;__V6.step(240);
      return JSON.stringify({bricks_after:g.bricks.length,bricks_before:before,flying:g.flying.length,bossHp:Math.round(g.boss.hp)});})()`,
    returnByValue: true,
  });
  console.log('B 连吐4块:', B.result && B.result.value);

  console.log('errors:', errs.length ? errs.join('\n') : 'none');
  ws.close(); process.exit(0);
})();
