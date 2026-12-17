import {createServer} from 'node:http';
import {readFileSync,writeFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
const server=createServer((req,res)=>{
  req.url=req.url.split('?')[0];
  if(!/^\/src\/[a-z]+\/[a-z-]+\.(js|css|html)$/.test(req.url))return res.writeHead(404).end();
  try{
    let body=readFileSync('.'+req.url,'utf8');
    if(req.url.endsWith('.html'))body=body.replace('<script type="module"',`<script>
    window.syncCalls=[];window.browser={runtime:{sendMessage:msg=>window.syncCalls.push(msg.type)},storage:{session:{get:async()=>({})},local:{get:async()=>({scope:'locals',recap:{year:2026,version:2,coverage:{read:161,total:161,unique:161,excluded:[],pages:9,years:[2025,2026]},events:
      [2025,2026,2026].map((y,id)=>({id,date:y+'-01-02',name:'Sample',registered:24,capacity:32,opponents:[{id:'0000000012',name:'Test player'},null],type:id===2?'regional':'local',rounds:['W','L'],rank:2}))
    }})},onChanged:{addListener(){}}}};
    window.addEventListener('load',async()=>{
      try{
        if(location.pathname.includes('card/')){
          const name=document.querySelector('#card-name');
          name.value='Léo_75';
          name.dispatchEvent(new Event('input'));
          const select=document.querySelector('#card-scope');
          const year=document.querySelector('#card-year');
          const change=(node,value)=>{ node.value=value; node.dispatchEvent(new Event('change')); };
          change(year,'2026');
          change(select,'majors');
          const description=()=>document.querySelector('canvas').getAttribute('aria-label');
          if(!description().includes('2 / 24') || !description().includes('2026 Recap') || !description().includes('1 event'))throw Error(description());
          change(year,'2025');
          if(select.value!=='locals'||!description().includes('2025 Recap'))throw Error(description());
          change(year,'all');
          if(select.value!=='majors')throw Error('category not restored');
          change(select,'locals');
          if(!description().includes('2 events'))throw Error(description());
          select.value='combined';
          select.dispatchEvent(new Event('change'));
          const desc=document.querySelector('canvas').getAttribute('aria-label');
          if(!desc.includes('Léo_75')||!desc.includes('3 events'))throw Error(desc);
          HTMLAnchorElement.prototype.click=function(){};
          const blob=await new Promise(resolve=>{
            URL.createObjectURL=b=>{resolve(b);return 'blob:sample'};
            document.querySelector('#download-pdf').click();
          });
          const reader=new FileReader();
          reader.onload=()=>{document.body.textContent=reader.result;document.title='PASS'};
          reader.readAsDataURL(blob);
          return;
        }
        if(location.pathname.includes('popup')){
          const tabs=document.querySelectorAll('.periods button');
          tabs[2].click();
          if(!document.querySelector('#title').textContent.includes('2025') || !document.body.textContent.includes('161 / 161'))throw Error('popup');
          document.title='PASS';
          return;
        }
        document.querySelector('#sync-now').click();
        document.querySelector('#full-sync').click();
        if(window.syncCalls.join(',')!=='sync,fullSync')throw Error('Incorrect sync actions');
        if(document.querySelector('.c-rank').textContent!=='2 / 24' || !document.querySelector('#rows-narrow').textContent.includes('2 / 24'))throw Error('Missing placement');
        if(!document.querySelector('.registration-count').textContent.includes('24 registered · 32 places'))throw Error('Missing counts');
        const search=document.querySelector('#opponent-search');
        const findOpponent=value=>{search.value=value;search.dispatchEvent(new Event('input'))};
        const head=()=>document.querySelector('#opponent-list').textContent;
        findOpponent('0000000012');
        if(!head().includes('2 matches')||!head().includes('100%'))throw Error(head());
        findOpponent('0000000013');
        if(head().includes('Test player'))throw Error('ID filter failed');
        findOpponent('Test player');
        document.querySelector('#opponent-combined').click();
        if(!head().includes('3 matches'))throw Error('Combined failed');
        const read=()=>document.querySelector('#overview').textContent;
        let buttons=document.querySelectorAll('#years button');
        if(!read().includes('Matches6'))throw Error(read());
        buttons[2].click();
        if(!read().includes('Matches2')||!document.querySelector('#make-card').href.endsWith('year=2025'))throw Error(read());
        buttons=document.querySelectorAll('#years button');
        buttons[0].click();
        if(!read().includes('Matches6'))throw Error(read());
        document.title='PASS';
      }catch(e){document.title='FAIL '+e}
    });
    </script><script type="module"`);
    res.setHeader('content-type',req.url.endsWith('js')?'text/javascript':req.url.endsWith('css')?'text/css':'text/html');
    res.end(body);
  }catch{res.writeHead(404).end()}
});
server.listen(0,'127.0.0.1',()=>{
  const chrome = process.env.CHROME_PATH || (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : process.platform === 'darwin' ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');
  execFile(chrome,['--headless','--disable-background-networking','--no-first-run','--user-data-dir='+mkdtempSync(tmpdir()+'/recap-ui-'),'--virtual-time-budget=3000','--dump-dom','http://127.0.0.1:'+server.address().port+(process.argv[2]==='card'?'/src/card/card.html?year=all':process.argv[2]==='popup'?'/src/popup/popup.html':'/src/stats/stats.html')],{windowsHide:true,timeout:15000,maxBuffer:8000000},(error,out,err)=>{
    if (error || !out.includes('<title>PASS</title>')) {
      console.error(error, err, out.match(/<title>.*?<\/title>/)?.[0]);
      process.exitCode = 1;
    } else console.log('Chrome season tabs passed');
    if(process.argv[2]==='card' && out.includes('<title>PASS</title>')){
      const bytes=Buffer.from(out.split('base64,')[1].split('<')[0],'base64');
      if(!bytes.toString('ascii',0,5).startsWith('%PDF-'))throw Error('Missing PDF');
      if(process.argv[3])writeFileSync(process.argv[3], bytes);
    }
    server.close();
  });
});
