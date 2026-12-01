/**
 * 一次连接，跑多个场景并各截一张图。
 * 用法：node tools/shot3.js <基础url> <输出目录> [场景名 ...]
 * 场景通过页面里的 __junk 调试钩子驱动（见 game/assets/scripts/Boot.ts）。
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE = process.argv[2];
const OUTDIR = process.argv[3];
const ONLY = process.argv.slice(4);

const S = {
  '02_开局': "__junk.game.reset();__junk.start();__junk.axis(1,0);__junk.step(150);__junk.axis(0,0);__junk.step(30);",
  '03_卸货': "__junk.game.reset();__junk.start();var g=__junk.game;g.player.x=1700;g.player.y=715;g.player.load=70;__junk.step(52);",
  '04_Boss': "__junk.game.reset();__junk.start();var g=__junk.game;g.stationOn=true;g.gates.forEach(function(x){if(x.type==='boss')x.open=true;});g.player.x=2350;g.player.y=880;__junk.step(30);if(g.boss)g.boss.hp=560;__junk.step(25);",
};

const get = (u) => new Promise((res, rej) => {
  http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej);
});

(async () => {
  let list = [];
  for (let i = 0; i < 30; i++) {
    try { list = await get('http://127.0.0.1:9333/json/list'); if (list.length) break; } catch (e) {}
    await new Promise((r) => setTimeout(r, 250));
  }
  const page = list.find((t) => t.type === 'page');
  if (!page) { console.error('no page'); process.exit(1); }

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pending = new Map();
  const errs = [];
  const send = (method, params) => new Promise((res) => {
    const mid = ++id;
    pending.set(mid, res);
    ws.send(JSON.stringify({ id: mid, method, params: params || {} }));
  });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); return; }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception || {}).description);
  };

  await new Promise((r) => (ws.onopen = r));
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1334, height: 750, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: BASE });

  // 等 __junk 可用
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 400));
    const r = await send('Runtime.evaluate', { expression: '!!(window.__junk && window.__junk.game)', returnByValue: true });
    if (r && r.result && r.result.value) break;
  }

  fs.mkdirSync(OUTDIR, { recursive: true });
  for (const name of Object.keys(S)) {
    if (ONLY.length && ONLY.indexOf(name) < 0) continue;
    const r = await send('Runtime.evaluate', { expression: S[name], returnByValue: true });
    if (r && r.exceptionDetails) errs.push(name + ': ' + r.exceptionDetails.text);
    await new Promise((r2) => setTimeout(r2, 500));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const out = path.join(OUTDIR, 'cocos_' + name + '.png');
      fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
      console.log('ok ' + out + ' ' + fs.statSync(out).size);
    } else {
      console.log('fail ' + name);
    }
  }
  if (errs.length) console.log('--- errors ---\n' + errs.join('\n'));
  ws.close();
  process.exit(0);
})();
