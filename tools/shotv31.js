/**
 * 给 v31-duo-test.html 拍验证图（CDP，不依赖 playwright）。
 * 用法：node tools/shotv31.js <输出目录>
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || 'D:\\vibe coding\\垃圾吞噬者\\截图\\v31';
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v31-duo-test.html';

const S = [
  ['01_双人开局', "__V4.reset();__V4.G.players[1].x=340;__V4.G.players[1].y=250;__V4.step(50);"],
  ['02_配料台合成', "__V4.reset();var p=__V4.G.players[0];p.x=870;p.y=405;__V4.give(1,'metal',1);__V4.give(1,'glass',1);__V4.step(75);"],
  ['03_接砖过载', "__V4.reset();var a=__V4.G.players[0],b=__V4.G.players[1];a.x=480;a.y=450;a.facing=0;b.x=640;b.y=450;__V4.give(1,'metal',1);__V4.step(4);__V4.spitP1();__V4.step(7);__V4.spitP2();__V4.step(2);"],
  ['04_喂对卡槽', "__V4.reset();var a=__V4.G.players[0];a.x=1280;a.y=450;a.facing=0;__V4.openMouth();__V4.step(6);__V4.fly('metal');__V4.step(11);"],
  ['05_合砖喂食', "__V4.reset();var a=__V4.G.players[0];a.x=1280;a.y=450;__V4.openMouth();__V4.step(6);__V4.fly('mirror');__V4.step(11);"],
  ['06_阶段推进', "__V4.reset();var a=__V4.G.players[0];a.x=1280;a.y=450;__V4.openMouth();__V4.step(4);__V4.fly('metal');__V4.step(12);__V4.fly('metal');__V4.step(12);"],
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
    if (m.method === 'Runtime.exceptionThrown') errs.push(((m.params.exceptionDetails.exception || {}).description) || m.params.exceptionDetails.text);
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
      const f = path.join(OUT, 'v31_' + name + '.png');
      fs.writeFileSync(f, Buffer.from(shot.data, 'base64'));
      const st = await send('Runtime.evaluate', {
        expression: "JSON.stringify({rack0:__V4.G.players[0].rack.length,rack1:__V4.G.players[1].rack.length,combos:__V4.G.combos,caught:__V4.G.caught,phase:__V4.G.boss.phase,slots:__V4.G.boss.slots,zoom:+__V4.cam.zoom.toFixed(2),over:__V4.G.over,win:__V4.G.win})",
        returnByValue: true,
      });
      console.log('ok ' + name + ' ' + fs.statSync(f).size + '  ' + (st.result ? st.result.value : ''));
    } else console.log('fail ' + name);
  }
  if (errs.length) console.log('--- errors ---\n' + errs.join('\n'));
  ws.close(); process.exit(0);
})();
