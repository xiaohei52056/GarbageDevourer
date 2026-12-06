// 打印页面加载失败的网络请求
const http = require('http');
const PORT = 9222;
function get(path) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port: PORT, path }, r => { let d=''; r.on('data', c=>d+=c); r.on('end', ()=>res(d)); }).on('error', rej);
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const tabs = JSON.parse(await get('/json'));
  const page = tabs.find(t => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0; const pend = new Map(); const reqs = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
    else if (m.method === 'Network.requestWillBeSent') reqs.set(m.params.requestId, m.params.request.url);
    else if (m.method === 'Network.loadingFailed') console.log('FAIL', m.params.type, m.params.errorText, reqs.get(m.params.requestId));
    else if (m.method === 'Network.responseReceived' && m.params.response.status >= 400) console.log('HTTP', m.params.response.status, m.params.response.url);
  };
  await new Promise(r => (ws.onopen = r));
  const send = (method, params={}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({id:i, method, params})); });
  await send('Network.enable');
  await send('Page.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:8899/index.html?t=' + Date.now() });
  await sleep(9000);
  process.exit(0);
})();

