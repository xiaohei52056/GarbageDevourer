const http = require('http');
const fs = require('fs');
const path = require('path');

const OUT = process.argv[2] || 'D:\\vibe coding\\垃圾吞噬者\\截图\\v6';
const URL_ = 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v6-solo.html';

const S = [
  ['01_开局', '(()=>{__V6.reset();__V6.step(40);})()'],
  ['02_冲刺', '(()=>{__V6.reset();const g=__V6.G;const p=g.players[0];p.x=600;p.y=420;p.facing=0;__V6.skill("dash");__V6.step(4);})()'],
  ['03_Boss撞闸门', '(()=>{__V6.reset();const g=__V6.G;g.players[0].x=790;g.players[0].y=420;g.boss.x=1180;g.boss.y=420;g.boss.mode="charge";g.boss.modeT=.55;g.boss.chargeDir=Math.PI;__V6.step(45);})()'],
  ['04_砸地预警', '(()=>{__V6.reset();const g=__V6.G;g.players[0].x=1200;g.players[0].y=470;g.boss.x=1420;g.boss.y=380;g.boss.mode="windupSlam";g.boss.modeT=.9;g.boss.tele={x:1240,y:470,r:150,t:.6};__V6.step(16);})()'],
  ['05_喂中掉血', '(()=>{__V6.reset();const g=__V6.G;g.players[0].x=1180;g.players[0].y=400;g.boss.open=true;g.boss.mouthT=9;__V6.feed();__V6.step(9);})()'],
  ['06_护盾与小怪', '(()=>{__V6.reset();const g=__V6.G;g.players[0].x=1180;g.players[0].y=440;__V6.spawnMinion();__V6.spawnMinion();__V6.spawnMinion();g.minions.forEach((m,i)=>{m.x=g.players[0].x+90+i*40;m.y=g.players[0].y-70+i*70;});__V6.skill("guard");__V6.step(12);})()'],
];

const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });

(async () => {
  let list = [];
  for (let i = 0; i < 30; i++) {
    try { list = await get('http://127.0.0.1:' + (process.env.PORT||9337) + '/json/list'); if (list.length) break; } catch (e) {}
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
    if (m.method === 'Runtime.exceptionThrown') errs.push(JSON.stringify((m.params.exceptionDetails.exception || {}).description || m.params.exceptionDetails.text).slice(0, 400));
  };
  await new Promise((r) => (ws.onopen = r));
  await send('Runtime.enable'); await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1334, height: 750, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: URL_ });
  for (let i = 0; i < 40; i++) {
    await new Promise((r) => setTimeout(r, 300));
    const r = await send('Runtime.evaluate', { expression: '!!window.__V6', returnByValue: true });
    if (r && r.result && r.result.value) break;
  }
  fs.mkdirSync(OUT, { recursive: true });
  for (const [name, expr] of S) {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    if (r && r.exceptionDetails) errs.push(name + ': ' + r.exceptionDetails.text);
    await new Promise((rr) => setTimeout(rr, 200));
    const shot = await send('Page.captureScreenshot', { format: 'png' });
    if (shot && shot.data) {
      const f = path.join(OUT, 'v6_' + name + '.png');
      fs.writeFileSync(f, Buffer.from(shot.data, 'base64'));
      const st = await send('Runtime.evaluate', {
        expression: 'JSON.stringify({gate:__V6.G.gate.hp,bossX:Math.round(__V6.G.boss.x),bossHp:Math.round(__V6.G.boss.hp),mode:__V6.G.boss.mode,minions:__V6.G.minions.length,hp:Math.round(__V6.G.players[0].hp),players:__V6.G.players.length})',
        returnByValue: true,
      });
      console.log('ok ' + name + ' ' + fs.statSync(f).size + '  ' + (st.result ? st.result.value : ''));
    } else console.log('fail ' + name);
  }
  if (errs.length) console.log('--- errors ---\n' + errs.join('\n'));
  ws.close(); process.exit(0);
})();
