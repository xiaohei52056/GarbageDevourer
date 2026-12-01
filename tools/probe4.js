// 一次性探针：跑 v4 场景 04 并逐帧打印，定位喂食为什么不生效
const http = require('http');
const get = (u) => new Promise((res, rej) => { http.get(u, (r) => { let d = ''; r.on('data', (c) => (d += c)); r.on('end', () => res(JSON.parse(d))); }).on('error', rej); });
(async () => {
  const list = await get('http://127.0.0.1:9335/json/list');
  const page = list.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pending = new Map();
  const send = (m, p) => new Promise((res) => { const mid = ++id; pending.set(mid, res); ws.send(JSON.stringify({ id: mid, method: m, params: p || {} })); });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  await new Promise((r) => (ws.onopen = r));
  await send('Runtime.enable');
  await send('Page.navigate', { url: 'file:///D:/vibe%20coding/%E5%9E%83%E5%9C%BE%E5%90%9E%E5%99%AC%E8%80%85/%E5%8E%9F%E5%9E%8B/v4-2p-feel.html' });
  await new Promise((r) => setTimeout(r, 2500));
  const expr = `(()=>{
    __V4.reset();
    const g=__V4.G;
    g.players[0].x=1300; g.players[0].y=380;
    g.players[1].x=1390; g.players[1].y=300;
    g.boss.open=true; g.boss.timer=8;
    __V4.feedMat("metal");
    const log=[];
    for(let i=0;i<16;i++){
      __V4.step(1);
      const f=g.flying[0];
      log.push(i+":"+(f?f.x.toFixed(0)+"/"+f.y.toFixed(0):"none")+"/g"+g.boss.gear+"/open"+(g.boss.open?1:0));
    }
    return log.join(" ");
  })()`;
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  const res = r.result || {};
  console.log(JSON.stringify(res.result && res.result.value));
  if (res.exceptionDetails) console.log(JSON.stringify(res.exceptionDetails).slice(0, 600));
  ws.close(); process.exit(0);
})();
