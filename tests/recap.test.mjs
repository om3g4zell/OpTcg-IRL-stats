import test from 'node:test';
import assert from 'node:assert/strict';
import {runSync} from '../src/lib/sync.js';
import {getResults,saveDrop,setAbsent,selectPeriod} from '../src/lib/drops.js';
import {tally,winRate} from '../src/lib/stats.js';

const events = Array.from({length:105},(_,i)=>({
  id:i+1, count_applicants:24, max_join_count:32, title:i===104?'Regional':'Store Tournament', game_title_id:4,
  start_datetime:i<100?'2025-03-01':'2026-03-01'
}));
const full={rounds:[{win_count:1},{lose_count:1},{win_count:1}]};
function sync(first=full,options={},list=events){
  return runSync({year:2026,delayMs:0,now:()=>new Date('2026-12-17'),...options,
    fetchImpl:async url=>{
      const offset=new URL(url).searchParams.get('offset');
      const success=offset!==null?{total:list.length,events:list.slice(+offset,+offset+100)}
        :url.includes('/1/history')?first:full;
      return {ok:true,json:async()=>({success})};
    }});
}

test('Two pages, unique IDs and two seasons',async()=>{
  const data=await sync(full,{},[...events,{...events[0],id:'1'}]);
  assert.equal(data.events.length,105);
  assert.equal(tally(data.events).games,315);
});
test('Late results, old empty cache and ranked partial results',async()=>{
  const empty=await sync({rounds:[]});
  assert.equal(empty.events.length,104);
  assert.equal(empty.issues[0].reason,'empty');
  empty.emptyLocals=[1];
  const partial=await sync({rounds:[{win_count:1}],user:{rank:1}},{previous:empty,refresh:true});
  assert.equal(tally(partial.events).games,313);
  const auto=await sync(full,{previous:partial,refresh:false});
  assert.equal(tally(auto.events).games,313);
  const manual=await sync(full,{previous:auto,refresh:true});
  assert.equal(tally(manual.events).games,315);
  const later=await sync(full,{previous:auto,refresh:false,now:()=>new Date('2026-12-19')});
  assert.equal(tally(later.events).games,313);
});
test('Unreadable events are identified, earlier results survive',async()=>{
  const bad=await sync({rounds:'bad'});
  assert.equal(bad.issues[0].reason,'unreadable');
  assert.equal(bad.events.length,104);
  const previous=await sync();
  for(const first of [{rounds:'bad'},{rounds:[]}]){
    const data=await sync(first,{previous,refresh:true});
    assert.equal(data.issues[0].retained,true);
    assert.equal(data.events.length,105);
  }
});
test('Premature end of pagination keeps previous results',async()=>{
  const previous=await sync();
  const data=await runSync({year:2026,previous,delayMs:0,fetchImpl:async()=>({
    ok:true,json:async()=>({success:{events:[],total:105}})
  })});
  assert.equal(data.sync.state,'failed');
  assert.equal(data.events.length,105);
});
test('Annual and combined records use the same attendance and drop adjustments',async()=>{
  const recap=await sync(full,{},[events[0],events[100],events[104]]);
  const db={recap,scope:'locals'};
  globalThis.browser={storage:{local:{get:async()=>db,set:async patch=>Object.assign(db,patch)}}};
  const all=await getResults('all');
  assert.equal(all.locals.length,2);
  assert.equal(all.majors.length,1);
  assert.equal((await getResults()).locals.length,1);
  await saveDrop(all,all.locals[0],1);
  await setAbsent(all,all.locals[1],true);
  const changed=await getResults('all');
  assert.equal(selectPeriod(changed,2026).absent.length,1);
  assert.equal(selectPeriod(changed,2025).locals[0].rounds.length,1);
  assert.equal(winRate(tally([...changed.locals,...changed.majors])),0.75);
});

test('Legacy snapshots include only the same player and keep missing events visible',async()=>{
  const {includeArchives}=await import('../src/lib/store.js');
  const archive={playerName:'A',events:[{id:500,date:'2024-02-01',type:'local',rounds:['W']}]};
  const other={playerName:'B',events:[{id:600,date:'2023-02-01',type:'local',rounds:['W']}]};
  globalThis.browser={storage:{local:{get:async()=>({'recap-2024':archive,'recap-2023':other})}}};
  const previous=await includeArchives({playerName:'A',events:[]});
  const result=await sync(full,{previous});
  assert.equal(result.events.length,106);
  assert.equal(result.issues[0].reason,'missing');
  assert.equal(result.events[0].id,500);
});

test('161 results across nine pages include the January 2024 local at offset 160',async()=>{
  const list=Array.from({length:161},(_,i)=>({...events[100],id:i+1}));
  list[160]={...list[160],title:'[JANUARY]ONE PIECE Store Tournament Event[ENG]',
    organizer_name:'Sample Store',start_datetime:'2024-01-20 12:00:00'};
  const offsets=[];
  const data=await runSync({year:2026,delayMs:0,fetchImpl:async url=>{
    const params=new URL(url).searchParams;
    if(!params.has('offset'))return {ok:true,json:async()=>({success:full})};
    const offset=Number(params.get('offset'));
    offsets.push(offset);
    return {ok:true,json:async()=>({success:{total:161,events:list.slice(offset,offset+Number(params.get('limit')))}})};
  }});
  assert.deepEqual(offsets,[0,20,40,60,80,100,120,140,160]);
  assert.equal(data.coverage.pages,9);
  assert.equal(data.coverage.read,161);
  assert.equal(data.events.length,161);
  assert.equal(data.events[0].organizer,'Sample Store');
  assert.equal(data.events[0].date,'2024-01-20');
  assert.equal(data.events[0].type,'local');
});

test('Classification depends on titles, including variants outside the venue catalog',async()=>{
  const {recapCandidate}=await import('../src/lib/classify.js');
  for(const [title,expected] of [
    ['Régional – Lyon','regional'],['Regionals','regional'],['Treasure-Cup','treasure_cup'],
    ['Extra Regulation Grand–Battle','extra_grand_battle'],['EGB','extra_grand_battle'],
    ['TREASURE CUP LILLE SIDE EVENT','treasure_cup'],['Treasure-Cup Lille Side-Event','treasure_cup'],
    ['Store Championships','store_championship'],['[FR] STORE CHAMPIONSHIP 2025','store_championship'],
    ['Store Treasure Cup Side Event','treasure_cup'],['Online Treasure Cup Side Event',undefined],['Online Store Championship',undefined],
    ['Pre-Regional','local'],['Store Treasure Cup','local'],['Store EGB','local'],
    ['Online Regional',undefined],['Side-Event','local']
  ]){
    assert.equal(recapCandidate({...events[0],title,start_datetime:'sam. 20/01/2024 19h30'})?.type,expected,title);
  }
});

test('Repeated pages cannot masquerade as a successful sync',async()=>{
  const result=await runSync({year:2026,delayMs:0,fetchImpl:async()=>({
    ok:true,json:async()=>({success:{total:161,events:events.slice(0,20)}})
  })});
  assert.equal(result.sync.state,'failed');
});

test('French One Piece releases count with English locals across game IDs', async () => {
  const releases = [
    ['2025-10-15', '[French Ver.] ONE PIECE CARD GAME 3rd Anniversary Event (Événement de sortie OP-13)'],
    ['2025-08-15', '[FR] ONE PIECE CARD GAME OP-12 Evénement de sortie'],
    ['2025-06-15', '[FR] ONE PIECE CARD GAME OP-11 Evénement de sortie'],
    ['2025-02-15', '[FR] ONE PIECE CARD GAME OP-09 Evénement de sortie spécial']
  ].map(([start_datetime,title],i)=>({id:200+i,game_title_id:'mock-fr',start_datetime,title}));
  const result = await sync(full, {}, [
    ...releases, events[0],
    {...releases[0],id:300,title:'[FR] DIGIMON CARD GAME Événement de sortie'},
    {...releases[0],id:301,is_canceled:1},
    {...releases[0],id:302,title:'[FR] ONE PIECE Online Regional'},
    {...releases[0],id:303,event_series_title:'[FR] ONE PIECE CARD GAME',title:'Regional Paris'}
  ]);
  const locals=result.events.filter(e=>e.type==='local');
  assert.equal(locals.length,5);
  assert.equal(tally(locals).games,15);
  assert.equal(result.events.find(e=>e.id===303).type,'regional');
  assert.deepEqual(result.coverage.excluded.map(e=>e.reason),['Other or unknown game','Canceled','Excluded format']);
});

test('French locals and previously identified Instant Events stay separate from Treasure Cups', async () => {
  const list = [
    ['2026-11-15','[FR] Combat des Héroïnes Vol.2 [EB-05]'],
    ['2026-08-15','[FR] Fêtes des Decks pour Débutants [ST-31]~[ST-36]'],
    ['2026-01-03','Instant Event',0],
    ['2026-04-15','TREASURE CUP SIDE EVENT',4],
    ...['03-01','03-02','03-03','03-04','03-05'].map(day =>
      ['2026-'+day,'[FR] Combat des Héroïnes (Leaders Héroïnes uniquement)']),
    ['2025-12-15','BANDAI CARD FEST 25-26 Retail'],
    ['2026-01-04','Instant Event',0],
    ['2026-01-01','[FR] Tournoi boutique'],
    ['2026-01-02','[FR] Tournoi boutique',9876]
  ].map(([start_datetime,title,game_title_id=1234],id)=>({id:id+1,title,start_datetime,game_title_id}));
  const previous = await sync(full, {}, [{...list[2],game_title_id:4}]);
  const result=await sync(full,{previous},list);
  assert.deepEqual(result.events.map(e=>e.id).sort((a,b)=>a-b),[1,2,3,4,5,6,7,8,9,12]);
  assert.ok(result.events.every(e=>e.type===(e.id===4?'treasure_cup':'local')));
  assert.equal(result.coverage.excluded.length,3);
});

test('Head to head separates namesakes, combines renamed accounts and respects drops',async()=>{
  const {byOpponent}=await import('../src/lib/stats.js');
  const {applyDrop}=await import('../src/lib/drops.js');
  const opponent=(player_name,member_number)=>[{player_name,member_number}];
  const history={rounds:[
    {round_no:2,lose_count:1,opponent_users:opponent('Alex','0000000002')},
    {round_no:1,win_count:1,opponent_users:opponent('Alex','0000000001')},
    {round_no:3,draw_count:1,opponent_users:opponent('Alex')},
    {round_no:4,opponent_users:opponent('BYE@@@','0000000001')},
    {round_no:5,lose_count:1,opponent_users:opponent('Alex',1)}
  ]};
  const old=await sync(history,{},[events[0]]);
  const newer=await sync({rounds:[{draw_count:1,opponent_users:opponent('New name',1)}]}, {},[{...events[100],id:1}]);
  const {rows,unassigned}=byOpponent([applyDrop(old.events[0],4),...newer.events]);
  assert.equal(unassigned,1);
  assert.equal(rows.length,2);
  assert.equal(rows[0].name,'New name');
  assert.equal(rows[0].games,2);
  assert.equal(rows[0].rate,0.5);
  assert.equal(rows[0].d,1);
  assert.equal(rows[0].w,1);
  assert.equal(rows[1].l,1);
  assert.equal(rows[0].matches[1].round,1);
});

test('Sync uses only list and history requests, with no background tabs for opponents',async t=>{
  const db={};
  const calls=[];
  let onMessage;
  const tabs=[];
  let finish;
  const done=new Promise(resolve=>{finish=resolve});
  const oldBrowser=globalThis.browser;
  const oldFetch=globalThis.fetch;
  t.after(()=>{globalThis.browser=oldBrowser;globalThis.fetch=oldFetch});
  globalThis.browser={
    runtime:{id:'test',getURL:path=>'chrome-extension://test/'+path,onMessage:{addListener:fn=>{onMessage=fn}}},
    tabs:{create:async opts=>{tabs.push(opts)}},
    storage:{
      session:{get:async()=>({tcgplusSession:{token:'fixture',userName:'Test'}})},
      local:{get:async()=>db,set:async patch=>{
        Object.assign(db,patch);
        if(db.recap.sync.state!=='syncing')finish();
      }}
    }
  };
  globalThis.fetch=async url=>{
    const path=new URL(url).pathname;
    calls.push(path);
    const success=path==='/api/user/my/event'?{total:1,events:[events[0]]}:
      {rounds:[{win_count:1,opponent_users:[{member_number:'0000000012',player_name:'Test player'}]}]};
    return {ok:true,json:async()=>({success})};
  };
  await import('../src/background.js');
  const response=await new Promise(resolve=>onMessage({type:'sync'},{id:'test',url:'chrome-extension://test/src/stats/stats.html'},resolve));
  assert.equal(response.ok,true);
  await done;
  assert.equal(db.recap.sync.state,'idle');
  assert.deepEqual(tabs,[]);
  assert.deepEqual(calls,['/api/user/my/event','/api/user/event/1/history']);
  assert.equal(db.recap.events[0].opponents[0].id,'0000000012');
});

test('Persistent incremental sync: nine pages, zero or one new history, full refresh on demand',async()=>{
  const list=Array.from({length:161},(_,i)=>({...events[0],id:i+1}));
  const calls=[];
  const fetchImpl=async url=>{
    const {pathname,searchParams}=new URL(url);
    calls.push(pathname);
    const offset=Number(searchParams.get('offset'));
    const success=searchParams.has('offset')?{total:list.length,events:list.slice(offset,offset+20)}
      :pathname.endsWith('/1/history')?{rounds:[]}
      :{rounds:[{win_count:1,opponent_users:[{member_number:'0000000012',player_name:'Alex'}]}]};
    return {ok:true,json:async()=>({success})};
  };
  const opts={year:2026,fetchImpl,delayMs:0};
  const first=await runSync({...opts,now:()=>new Date('2026-01-01')});
  assert.equal(first.events.length,160);
  assert.equal(first.issues.length,1);
  list[10].id=String(list[10].id);
  calls.length=0;
  const cached=await runSync({...opts,previous:JSON.parse(JSON.stringify(first)),now:()=>new Date('2026-12-17')});
  assert.equal(calls.length,9);
  assert.equal(cached.coverage.cached,161);
  assert.equal(cached.issues.length,1);
  assert.equal(cached.events[0].opponents[0].id,'0000000012');
  list.unshift({...events[0],id:162});
  calls.length=0;
  const updated=await runSync({...opts,previous:cached});
  assert.equal(calls.length,10);
  assert.deepEqual(calls.filter(path=>path.endsWith('/history')),['/api/user/event/162/history']);
  assert.equal(updated.events.length,161);
  assert.equal(updated.sync.done,1);
  assert.deepEqual(updated.events.filter(e=>e.isNew).map(e=>e.id),[162]);
  calls.length=0;
  const forced=await runSync({...opts,previous:updated,refresh:true});
  assert.equal(calls.length,9+162);
  assert.equal(forced.coverage.cached,0);
});

test('1.9.0 locals move to Majors offline and sync without fetching saved rounds', async t => {
  const list = ['TREASURE CUP LILLE SIDE EVENT', 'Store Championship', 'Side Event', 'Store Championships']
    .map((title, i) => ({...events[0], id:i+1, title}));
  const previous = await sync(full, {}, list);
  previous.playerName = 'Sample';
  for (const event of previous.events) event.type = 'local';
  previous.events[0].opponents[0] = {id:'0000000012',name:'Player'};
  const db = {recap:previous, scope:'majors', 'drop:["Sample",2025,1]':1, 'absent:["Sample",2025,4]':true};
  const oldBrowser = globalThis.browser;
  t.after(() => { globalThis.browser = oldBrowser; });
  globalThis.browser = {storage:{local:{get:async()=>db}}};
  const assertResults = async () => {
    const data = await getResults(2025);
    assert.deepEqual(data.majors.map(e=>e.type), ['treasure_cup','store_championship']);
    assert.deepEqual(data.locals.map(e=>e.id), [3]);
    assert.deepEqual(data.absent.map(e=>e.id), [4]);
    assert.deepEqual(data.majors[0].rounds, ['W']);
    assert.equal(data.majors[0].opponents[0].id,'0000000012');
    assert.equal(tally([...data.majors,...data.locals]).games,7);
  };
  await assertResults();
  const calls = [];
  db.recap = await runSync({year:2026, previous, delayMs:0, fetchImpl:async url=>{
    calls.push(new URL(url).pathname);
    return {ok:true,json:async()=>({success:{events:list,total:list.length}})};
  }});
  assert.deepEqual(calls, ['/api/user/my/event']);
  assert.equal(db.recap.events[0].type, 'treasure_cup');
  assert.equal(db.recap.events[1].type, 'store_championship');
  await assertResults();
});

test('Registrations of 64 or more promote locals only, regardless of available places', async () => {
  const list = [63, '65', 0, '230', 20, '64'].map((count_applicants, i) => ({
    ...events[0], id:i+1, count_applicants, max_join_count:256,
    title:i===4 ? 'Regional' : 'Instant Event'
  }));
  const result = await sync(full, {}, list);
  assert.deepEqual(result.events.map(e => e.type), ['local','large_event','local','large_event','regional','large_event']);
  assert.deepEqual(result.events.map(e => e.registered), [63,65,0,230,20,64]);
  assert.equal(result.events[0].capacity,256);
});

test('Backfill only the missing details, preserve old rounds, then reuse the registration count',async()=>{
  const listing={...events[0],id:99,title:'Instant Event',count_applicants:null,max_join_count:256};
  const previous={year:2026,events:[{id:99,date:'2025-03-01',type:'local',rounds:['W','L'],rank:15}]};
  const calls=[];
  const opts={year:2026,delayMs:0,fetchImpl:async url=>{
    const path=new URL(url).pathname;
    calls.push(path);
    const success=path.endsWith('/my/event')?{events:[listing],total:1}:
      {event:{id:'99',max_join_count:256},count_applicants:230};
    return {ok:true,json:async()=>({success})};
  }};
  const updated=await runSync({...opts,previous});
  assert.deepEqual(calls,['/api/user/my/event','/api/user/event/99']);
  assert.deepEqual(updated.events[0].rounds,['W','L']);
  assert.equal(updated.events[0].type,'large_event');
  assert.equal(updated.events[0].registered,230);
  calls.length=0;
  const cached=await runSync({...opts,previous:updated});
  assert.deepEqual(calls,['/api/user/my/event']);
  assert.equal(cached.events[0].type,'large_event');
  listing.count_applicants=63;
  const corrected=await runSync({...opts,previous:cached});
  assert.equal(corrected.events[0].type,'local');
});

test('Unavailable details keep the original rounds and do not promote by capacity',async()=>{
  const event={...events[0],count_applicants:null,max_join_count:256};
  const result=await runSync({year:2026,delayMs:0,fetchImpl:async url=>{
    if(url.endsWith('/1'))return {status:403,ok:false};
    return {ok:true,json:async()=>({success:url.endsWith('/history')?full:{events:[event],total:1}})};
  }});
  assert.equal(result.sync.state,'idle');
  assert.deepEqual(result.events[0].rounds,['W','L','W']);
  assert.equal(result.events[0].registered,null);
  assert.equal(result.events[0].type,'local');
});

test('Large side events stay local in the list, in cached results and after a detail lookup', async t => {
  const list = [
    {title:'Side Event', count_applicants:65},
    {title:'REGIONAL – SIDE-EVENT', count_applicants:256},
    {title:'Open', event_series_title:'Side Events', count_applicants:100},
    {title:'SideEvent', count_applicants:null},
    {title:'Open', count_applicants:65},
    {title:'TREASURE CUP LILLE SIDE EVENT', count_applicants:128},
    {title:'Side Event', event_series_title:'Treasure Cup', count_applicants:48},
    {title:'Store Championship Side Event', count_applicants:128}
  ].map((e,i)=>({...events[0],...e,id:i+1}));
  const result = await runSync({year:2026,delayMs:0,fetchImpl:async url=>{
    const success=url.includes('offset=') ? {events:list,total:list.length} :
      url.endsWith('/history') ? full : {event:{id:4,max_join_count:128},count_applicants:90};
    return {ok:true,json:async()=>({success})};
  }});
  assert.deepEqual(result.events.map(e=>e.type),['local','local','local','local','large_event','treasure_cup','treasure_cup','local']);
  assert.equal(result.events[3].registered,90);
  const oldBrowser=globalThis.browser;
  t.after(()=>{globalThis.browser=oldBrowser});
  const recap={...result,events:result.events.map(e=>({...e,type:'large_event'}))};
  globalThis.browser={storage:{local:{get:async()=>({recap})}}};
  const corrected=await getResults('all');
  assert.deepEqual(corrected.majors.map(e=>e.id),[5,6,7]);
  assert.equal(corrected.locals.length,5);
  assert.equal(tally(corrected.locals).games,15);
});

test('Placements use registrations and keep missing or dropped results distinct', async () => {
  const {formatPlacement} = await import('../src/lib/stats.js');
  const event = {rank:15, registered:230, capacity:256};
  assert.equal(formatPlacement(event), '15 / 230');
  assert.equal(formatPlacement({...event, registered:null}), '15th');
  assert.equal(formatPlacement({...event, rank:null}), '—');
  assert.equal(formatPlacement({...event, original:event}), 'DNF');
});

test('Cached events at 64 registrations respect side event and Treasure Cup rules', async t => {
  const prior = globalThis.browser;
  t.after(() => { globalThis.browser = prior; });
  const recap = { year:2026, events:['Open','Side Event','Treasure Cup Lille Side Event'].map((name,id) =>
    ({id, name, type:'local', date:'2026-01-01', registered:64, rounds:['W']})) };
  globalThis.browser = {storage:{local:{get:async()=>({recap})}}};
  const data = await getResults('all');
  assert.deepEqual(data.majors.map(e => e.type), ['large_event','treasure_cup']);
  assert.deepEqual(data.locals.map(e => e.name), ['Side Event']);
});
