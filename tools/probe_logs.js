const http=require('http');const fs=require('fs');
const get=p=>new Promise((res,rej)=>http.get({host:'127.0.0.1',port:9222,path:p},r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>res(d));}).on('error',rej));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const tabs=JSON.parse(await get('/json'));const page=tabs.find(t=>t.type==='page');
 const ws=new WebSocket(page.webSocketDebuggerUrl);let id=0;const pend=new Map();const logs=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);
  if(m.id&&pend.has(m.id)){pend.get(m.id)(m.result);pend.delete(m.id);}
  if(m.method==='Runtime.consoleAPICalled'){logs.push('LOG '+m.params.args.map(a=>a.value||a.description||'').join(' '));}
  if(m.method==='Runtime.exceptionThrown'){logs.push('EXC '+JSON.stringify(m.params.exceptionDetails.exception&&m.params.exceptionDetails.exception.description||m.params.exceptionDetails.text));}
 };
 await new Promise(r=>ws.onopen=r);
 const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}));});
 await send('Runtime.enable');await send('Page.enable');
 await send('Page.navigate',{url:'http://127.0.0.1:8899/index.html'});
 await sleep(9000);
 const st=await send('Runtime.evaluate',{expression:'document.title',returnByValue:true});
 console.log('T',st.result&&st.result.value);
 console.log(logs.slice(0,20).join('\n'));
 process.exit(0);
})();
