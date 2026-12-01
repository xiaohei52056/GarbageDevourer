/**
 * 给 v3-core-test.html 拍几张验证图（走 CDP，不依赖 playwright）。
 * 用法：node tools/shotv3.js <输出目录>
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || 'D:\\vibe coding\\垃圾吞噬者\\截图\\v3';
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v3-core-test.html';

const S = [
  ['01_开局', "__V3.reset();__V3.step(40);"],
  ['02_压砖中', "__V3.reset();__V3.G.belly.metal=3;__V3.step(45);"],
  ['03_吐砖飞向进料口', "__V3.reset();__V3.G.belly.metal=6;__V3.step(90);__V3.G.player.x=520;__V3.G.player.y=380;__V3.G.player.facing=0;__V3.G.boss.open=true;__V3.G.boss.timer=6;__V3.step(3);__V3.spit();__V3.step(7);"],
  ['04_卡住齿轮', "__V3.reset();__V3.G.belly.metal=6;__V3.step(90);__V3.G.boss.open=true;__V3.G.boss.timer=8;__V3.G.player.x=620;__V3.G.player.y=380;__V3.feedMat('metal');__V3.step(14);"],
  ['05_砖压住压板', "__V3.reset();__V3.G.bricks.push({x:690,y:505,mat:'metal',r:26,born:0});__V3.G.player.x=420;__V3.G.player.y=560;__V3.step(30);"],
];

const get = (u) => new Promise((res, rej) => {
  http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
});

(async () => {
  let list = [];
  for (let i = 0; i < 30; i++) {
    try { list = await get('http://127.0.0.1:9334/json/list'); if (list.length) break; } catch (e) {}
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
    const r = await send('Runtime.evaluate', { expression: '!!window.__V3', returnByValue: true });
    if (r && r.result && r.result.value) break;
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, expr] of S) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r && r.exceptionDetails) errs.push(name + ': ' + r.exceptionDetails.text + ' ' + ((r.exceptionDetails.exception || {}).description || ''));
    await new Promise((rr) => setTimeout(rr, 260));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const f = path.join(OUT, 'v3_' + name + '.png');
      fs.writeFileSync(f, Buffer.from(shot.data, 'base64'));
      const st = await send('Runtime.evaluate', {
        expression: "JSON.stringify({belly:__V3.G.belly,rack:__V3.G.rack.length,gear:__V3.G.boss.gear,plate:__V3.G.plate.on,bricks:__V3.G.bricks.length,over:__V3.G.over,win:__V3.G.win})",
        returnByValue: true,
      });
      console.log('ok ' + name + ' ' + fs.statSync(f).size + '  ' + (st.result ? st.result.value : ''));
    } else console.log('fail ' + name);
  }
  if (errs.length) console.log('--- errors ---\n' + errs.join('\n'));
  ws.close(); process.exit(0);
})();
