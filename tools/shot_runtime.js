// 用 CDP 打开构建版、按键进关、截一帧
const fs = require('fs');
const http = require('http');

const PORT = 9222;
const OUT = process.argv[2] || 'shot.png';

function get(path) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port: PORT, path }, r => {
      let d = '';
      r.on('data', c => (d += c));
      r.on('end', () => res(d));
    }).on('error', rej);
  });
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  let tabs = [];
  for (let i = 0; i < 30; i++) {
    try { tabs = JSON.parse(await get('/json')); if (tabs.length) break; } catch (e) {}
    await sleep(500);
  }
  const page = tabs.find(t => t.type === 'page');
  if (!page) { console.log('NO_PAGE'); process.exit(1); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  let id = 0;
  const pend = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pend.has(m.id)) { pend.get(m.id)(m.result); pend.delete(m.id); }
  };
  await new Promise(r => (ws.onopen = r));
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });

  await send('Network.enable');
  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Page.navigate', { url: 'http://127.0.0.1:8899/index.html?t=' + Date.now() });
  await sleep(9000);

  // 打日志
  const st = await send('Runtime.evaluate', { expression: '(function(){return document.title+"|"+document.body.innerText.slice(0,80);})()', returnByValue: true });
  console.log('STATE', JSON.stringify(st.result && st.result.value));

  // 空格开始
  const key = async (type, code, keyCode, text) => send('Input.dispatchKeyEvent', {
    type, code, key: code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, text,
  });
  await key('keyDown', 'Space', 32, ' ');
  await key('keyUp', 'Space', 32, '');
  await sleep(8200);

  // 往右走一小段，让画面进入"正在玩"的状态
  await key('keyDown', 'KeyD', 68, 'd');
  await sleep(700);
  await key('keyUp', 'KeyD', 68, '');
  await sleep(1600);

  // 点一下，确保拿到焦点
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 667, y: 375, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 667, y: 375, button: 'left', clickCount: 1 });
  await sleep(1500);

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (!shot.data) { console.log('NO_SHOT'); process.exit(1); }
  fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
  console.log('SAVED', OUT);
  ws.close();
  process.exit(0);
})();
