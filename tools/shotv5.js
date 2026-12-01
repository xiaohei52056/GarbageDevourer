/**
 * v5-skills-boss.html 截图。用法：node tools/shotv5.js <输出目录>
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || 'D:\\vibe coding\\垃圾吞噬者\\截图\\v5';
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v5-skills-boss.html';

const S = [
  ['01_开局与小怪', '(()=>{__V5.reset();const g=__V5.G;__V5.spawnMinion();__V5.spawnMinion();__V5.spawnMinion();g.minions.forEach((m,i)=>{m.x=g.players[0].x+220+i*70;m.y=g.players[0].y-60+i*60;});__V5.step(30);})()'],
  ['02_冲刺', '(()=>{__V5.reset();const g=__V5.G;const p=g.players[0];p.x=520;p.y=420;p.facing=0;__V5.skill("p1","dash");__V5.step(4);})()'],
  ['03_冲撞预警', '(()=>{__V5.reset();const g=__V5.G;g.players[0].x=1200;g.players[0].y=400;g.boss.x=1420;g.boss.y=400;g.boss.mode="windupCharge";g.boss.modeT=.7;g.boss.chargeDir=Math.PI;__V5.step(3);})()'],
  ['04_砸地预警', '(()=>{__V5.reset();const g=__V5.G;g.players[0].x=1210;g.players[0].y=430;g.players[1].x=1300;g.players[1].y=520;g.boss.x=1420;g.boss.y=380;g.boss.mode="windupSlam";g.boss.modeT=.9;g.boss.tele={x:1240,y:450,r:150,t:.62};__V5.step(16);})()'],
  ['05_喂中掉血', '(()=>{__V5.reset();const g=__V5.G;g.players[0].x=1180;g.players[0].y=400;g.players[1].x=1250;g.players[1].y=320;g.boss.open=true;g.boss.mouthT=9;__V5.feed();__V5.step(9);})()'],
  ['06_二阶段小怪潮', '(()=>{__V5.reset();const g=__V5.G;g.players[0].x=1180;g.players[0].y=430;g.players[1].x=1250;g.players[1].y=340;__V5.hurtBoss(320);__V5.step(40);})()'],
];

const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });

(async () => {
  let list = [];
  for (let i = 0; i < 30; i++) {
    try { list = await get('http://127.0.0.1:9336/json/list'); if (list.length) break; } catch (e) {}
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
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1334, height: 750, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 300));
    const r = await send('Runtime.evaluate', { expression: '!!window.__V5', returnByValue: true });
    if (r && r.result && r.result.value) break;
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, expr] of S) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r && r.exceptionDetails) errs.push(name + ': ' + r.exceptionDetails.text + ' ' + ((r.exceptionDetails.exception || {}).description || ''));
    await new Promise((rr) => setTimeout(rr, 220));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const f = path.join(OUT, 'v5_' + name + '.png');
      fs.writeFileSync(f, Buffer.from(shot.data, 'base64'));
      const st = await send('Runtime.evaluate', {
        expression: 'JSON.stringify({bossHp:Math.round(__V5.G.boss.hp),phase:__V5.G.boss.phase,mode:__V5.G.boss.mode,minions:__V5.G.minions.length,p1:Math.round(__V5.G.players[0].hp)})',
        returnByValue: true,
      });
      console.log('ok ' + name + ' ' + fs.statSync(f).size + '  ' + (st.result ? st.result.value : ''));
    } else console.log('fail ' + name);
  }
  if (errs.length) console.log('--- errors ---\n' + errs.join('\n'));
  ws.close(); process.exit(0);
})();
