import {test} from 'node:test';
import assert from 'node:assert/strict';
import {suppress} from './src/filter.js';
test('only slow dialog suppressed, reversible',()=>{
  let dialogs=0, events=0;
  const proto={ShowConnectedSlowDetails(){dialogs++}, OnBatteryStateChanged(){events++;this.ShowConnectedSlowDetails()}};
  const store=Object.create(proto);
  const undo=suppress(store);
  store.OnBatteryStateChanged();
  assert.deepEqual([events,dialogs],[1,0]);
  undo();
  store.OnBatteryStateChanged();
  assert.deepEqual([events,dialogs],[2,1]);
  assert.equal(store.ShowConnectedSlowDetails,proto.ShowConnectedSlowDetails);
});
test('unknown and competing hooks left alone',()=>{
  assert.equal(suppress({}),null);
  const store=Object.create({ShowConnectedSlowDetails(){},OnBatteryStateChanged(){this.ShowConnectedSlowDetails()}});
  const undo=suppress(store);
  assert.equal(suppress(store),null);
  const later=store.ShowConnectedSlowDetails=()=>42;
  undo();
  assert.equal(store.ShowConnectedSlowDetails,later);
});
import {fresh,ready,sample,restore,blocked,version,describe} from './src/observation.js';
const day=86400000;
test('all three thresholds required and reset on alert',()=>{
 const s={...fresh('a',0),ms:72000000,plugs:15};
 assert.equal(ready(s,14*day-1),false);
 assert.equal(ready({...s,ms:s.ms-1},14*day),false);
 assert.equal(ready({...s,plugs:14},14*day),false);
 assert.equal(ready(s,14*day),true);
 assert.match(describe(s,14*day).suggestion,/turning the filter off/);
 const n=blocked(s,14*day);
 assert.deepEqual(n,fresh('a',14*day,1));
 assert.equal(ready(n,15*day),false);
});
test('OS and client builds restart the epoch, reload preserves it',()=>{
 const info={sOSVersionId:'3.9.8',sOSBuildId:'123',nSteamVersion:123};
 const id=version(info), s=fresh(id,0,9);
 assert.deepEqual(restore(JSON.parse(JSON.stringify(s)),id,100),s);
 for (const change of [{sOSVersionId:'4'},{sOSBuildId:'124'},{nSteamVersion:124}]){
   const next=version({...info,...change});
   assert.deepEqual(restore(s,next,100),fresh(next,100));
 }
 assert.throws(()=>version({}));
});
test('startup, slow transitions, sleep and clock jumps',()=>{
 const s=fresh('a',0);
 let prev;
 for(const [ac,t,m=t] of [[2,0],[3,10000],[2,20000],[1,30000],[3,40000],[2,day],[2,day+10000,day+10]])
   prev=sample(s,prev,ac,t,m);
 assert.equal(s.plugs,1);assert.equal(s.ms,20000);
});
test('count interception, detect removal and changed Steam routing',()=>{
 class Store {ShowConnectedSlowDetails(){} OnBatteryStateChanged(){this.ShowConnectedSlowDetails()}}
 const store=new Store();let total=0;
 const undo=suppress(store,()=>total++);
 assert.equal(undo.valid(),true);
 store.OnBatteryStateChanged();assert.equal(total,1);
 Store.prototype.OnBatteryStateChanged=()=>{};
 assert.equal(undo.valid(),false);undo();
 assert.equal(suppress(store),null);
});
function words(node) {
 if(Array.isArray(node))return node.map(words).join("");
 if(typeof node==="string" || typeof node==="number")return String(node);
 if(!node?.props)return "";
 return words(node.props.children);
}
function historyFrom(row) {
 let modal,closed=false;
 DFL._show=x=>{
   modal=x;
   return {ClosedPromise:Promise.resolve(),Close(){closed=true}};
 };
 row.onClick();
 assert.equal(modal.props.bAlertDialog,true);
 assert.equal(closed,false);
 return words(modal.props.strDescription);
}
test('installed bundle lifecycle, counter and preference',async()=>{
 const mem=new Map();
 class Store {
   m_bHasBattery=true; m_eACState=2;
   ShowConnectedSlowDetails(){throw Error("unexpected dialog")}
   OnBatteryStateChanged(){this.ShowConnectedSlowDetails()}
 }
 const store=new Store();
 globalThis.localStorage={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v)};
 globalThis.window={SystemPowerStore:store, SteamClient:{System:{GetSystemInfo:async()=>({sOSVersionId:'3',sOSBuildId:'4',nSteamVersion:5})}},
   clearTimeout, setTimeout, setInterval:()=>0,__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit:{
   connect:()=>({_version:2,callable:()=>async()=>null,useQuickAccessVisible:()=>true})}};
 globalThis.SP_JSX={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
 globalThis.SP_REACT={useState:x=>[x,()=>{}],useEffect:()=>{}};
 globalThis.DFL={showModal:(...a)=>DFL._show(...a),Navigation:{CloseSideMenus(){}}};
 const start=(await import('./dist/index.js?lifecycle')).default;
 let plugin=start();
 await Promise.resolve();
 assert.equal(Object.hasOwn(store,"ShowConnectedSlowDetails"),false);
 plugin.content.type().props.children[0].props.children.props.onChange({data:"banner"});
 store.OnBatteryStateChanged();
 plugin.onDismount();
 plugin=start();
 await Promise.resolve();
 const field=()=>plugin.content.type().props.children[0].props.children.props;
 assert.equal(field().description,en.bannerHint);
 const button=plugin.content.type().props.children[1].props.children.props;
 assert.match(historyFrom(button),/1 dialog hidden/);
 assert.equal(field().selectedOption,"banner");
 field().onChange({data:"steam"});
 assert.equal(field().selectedOption,"steam");
 assert.equal(field().description,en.steamHint);
 assert.equal(plugin.content.type().props.children[1],false);
 plugin.onDismount();
 plugin=start(); await Promise.resolve();
 assert.equal(field().selectedOption,"steam");
 plugin.onDismount();
});
import {messages,resolveMessages} from './src/language.js';
import en from './src/locales/en.js';
import fr from './src/locales/fr.js';
test('Steam language takes priority, English fallback, translations match',async()=>{
 const client=lang=>({Settings:{GetCurrentLanguage:async()=>lang}});
 assert.equal(await resolveMessages(client('french'),'en-US'),fr);
 assert.equal(await resolveMessages(client('english'),'fr-FR'),en);
 assert.equal(await resolveMessages(client('german'),'fr-FR'),messages('de'));
 assert.equal(await resolveMessages(null,'fr_CA'),fr);
 assert.equal(await resolveMessages({Settings:{GetCurrentLanguage(){throw Error()}}},undefined),en);
 assert.equal(messages('FR-fr'),fr);
 assert.deepEqual(Object.keys(en).sort(),Object.keys(fr).sort());
 for(const key in en) {
   const params=s=>(s.match(/\{\w+\}/g)??[]).sort();
   assert.deepEqual(params(en[key]),params(fr[key]));
   assert.ok(fr[key].length);
 }
 const s=fresh('build',0,2);
 assert.match(describe(s,day,fr).count,/2 fenêtres masquées/);
 assert.match(describe({...s,plugs:15,ms:72000000},14*day,fr).suggestion,/désactiver/);
});
test('frozen store, conflicting callback, unavailable dialog',()=>{
 class Store {ShowConnectedSlowDetails(){} OnBatteryStateChanged(){this.ShowConnectedSlowDetails()}}
 assert.equal(suppress(Object.freeze(new Store())),null);
 const store=new Store();
 const undo=suppress(store);
 const original=store.OnBatteryStateChanged;
 store.OnBatteryStateChanged=()=>{};
 assert.equal(undo.valid(),false);
 undo();
 assert.equal(suppress(store),null);
 store.OnBatteryStateChanged=original;
 const repaired=suppress(store);
 assert.equal(repaired.valid(),true);
 repaired();
 assert.equal(suppress({OnBatteryStateChanged(){}}),null);
});
test('built panel resolves Steam language and retains v2 history',async()=>{
 const key='legion-power.observation.v2';
 const previous=fresh('3/4/5',Date.now()-day,3);
 previous.plugs=4;
 localStorage.setItem(key,JSON.stringify(previous));
 localStorage.setItem('legion-power.mute.v1',null);
 window.SteamClient.Settings={GetCurrentLanguage:async()=>'french'};
 window.navigator={language:'en-US'};
 const states=[];
 let index=0, effects=[];
 SP_REACT.useState=x=>{
   const i=index++;
   if(!(i in states))states[i]=x;
   return [states[i],v=>{states[i]=typeof v==='function'?v(states[i]):v}];
 };
 SP_REACT.useEffect=f=>effects.push(f);
 const start=(await import('./dist/index.js?panel')).default;
 const plugin=start();
 await Promise.resolve();
 function render(){
   index=0;effects=[];
   return plugin.content.type().props.children.map(row=>row.props.children.props);
 }
 render();
 effects[1]();
 await new Promise(r=>setImmediate(r));
 const [filter,history,drain,battery,profile,screen]=render();
 assert.equal(profile.label,fr.profileToast); assert.equal(screen.label,fr.downloads); assert.equal(drain.label,fr.drain);
 assert.equal(filter.label,fr.slow);
 assert.equal(battery.label,fr.limit);
 assert.equal(filter.description,fr.silentHint);
 assert.doesNotMatch(filter.description,/4\/15/);
 assert.match(words(history.children),/Suivi des alertes/);
 const report=historyFrom(history);
 assert.match(report,/3 fenêtres masquées/);
 assert.match(report,/Branchements observés4 \/ 15/);
 assert.ok(report.includes(fr.historyWhy) && report.includes(fr.historyReset));
 assert.equal(words(drain.description),fr.drainOff);
 assert.ok(words(profile.description).includes(fr.profileOff));
 assert.equal(screen.description,fr.downloadHint);
 assert.equal(screen.children,fr.configure);
 assert.ok(!words(profile.description).includes("{profile}"));
 assert.equal(filter.selectedOption,"silent");
 assert.equal(filter.disabled,false);
 window.SteamClient.Settings.GetCurrentLanguage=async()=>'english';
 effects[1]();
 await new Promise(r=>setImmediate(r));
 assert.equal(render()[0].label,en.slow);
 plugin.onDismount();
 assert.deepEqual(JSON.parse(localStorage.getItem(key)),previous);
});
test("the unified panel keeps alerts and downloads usable when charging is read-only",async()=>{
 const calls=[], states=[], effects=[];
 window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit.connect=()=>({
   _version:2,callable:name=>async()=>{
     calls.push(name);
     if(name==="charge_status") return {status:"readonly",enabled:true};
     return null;
   },useQuickAccessVisible:()=>true
 });
 let idx=0;
 SP_REACT.useState=x=>{
   const i=idx++;
   if(!(i in states))states[i]=x;
   return [states[i],v=>{states[i]=typeof v==="function"?v(states[i]):v}];
 };
 SP_REACT.useEffect=f=>effects.push(f);
 const plugin=(await import('./dist/index.js?readonly')).default();
 await Promise.resolve();
 function render(){
   idx=0;effects.length=0;
   return plugin.content.type().props.children.filter(Boolean).map(r=>r.props.children.props);
 }
 render();
 const cleanup=effects.map(f=>f());
 await new Promise(r=>setImmediate(r));
 const [filter,history,drain,battery,profile,downloads]=render();
 assert.equal(words(history.children),en.history+"…");
 assert.equal(drain.label,en.drain);
 assert.equal(filter.label,en.slow);
 assert.equal(battery.disabled,true);
 assert.equal(battery.checked,true);
 assert.equal(battery.description,en.readonly);
 assert.equal(downloads.disabled,false);
 assert.equal(profile.label,en.profileToast);
 await battery.onChange(false);
 assert.ok(calls.includes("charge_status"));
 assert.ok(!calls.includes("set_limit"));
 cleanup.forEach(f=>f?.());
 plugin.onDismount();
});
test("a confirmed switch uses the driver reply, failures reload hardware state once",async()=>{
 const calls=[], states=[], deps=[], cleanup=[];
 let fail=false,idx,hook;
 window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit.connect=()=>({
   _version:2,useQuickAccessVisible:()=>true,callable:name=>async arg=>{
     if(name==="charge_status"){calls.push("read");return {status:"ok",enabled:true}}
     if(name==="set_limit"){calls.push(arg);if(fail) throw Error("not available");return arg}
     return null;
   }
 });
 SP_REACT.useState=x=>{
   const i=idx++;
   if(!(i in states))states[i]=x;
   return [states[i],v=>{states[i]=typeof v==="function"?v(states[i]):v}];
 };
 const effects=[];
 SP_REACT.useEffect=(f,values)=>{
   const i=hook++;
   if(!deps[i]||values.some((v,n)=>v!==deps[i][n])){
     effects.push(()=>{cleanup[i]?.();cleanup[i]=f()});
     deps[i]=values;
   }
 };
 const plugin=(await import('./dist/index.js?confirmation')).default();
 const render=()=>{
   idx=hook=0;
   const rows=plugin.content.type().props.children.filter(Boolean).map(r=>r.props.children.props);
   effects.splice(0).forEach(f=>f());
   return rows.find(row=>row.label===en.limit);
 };
 const finish=()=>new Promise(r=>setImmediate(r));
 render();await finish();
 const field=render();
 assert.equal(field.checked,true);
 const change=field.onChange(false);
 const repeated=field.onChange(false);
 assert.deepEqual(calls,["read",false]);
 assert.equal(render().disabled,true);
 await repeated;
 await change;await finish();
 assert.equal(render().checked,false);
 assert.deepEqual(calls,["read",false]);
 fail=true;
 await render().onChange(true);
 await finish();
 const result=render();
 assert.equal(result.checked,true);
 assert.equal(result.description,en.failed);
 assert.deepEqual(calls,["read",false,true,"read"]);
 cleanup.forEach(f=>f?.());
 plugin.onDismount();
});
test('Steam names, browser locales and all translated placeholders',async()=>{
 const cases={
   en:['english','en-US','unlisted','constructor'],
   fr:['french','fr-FR','fr_CA'],
   es:['spanish','latam','es-419','es-MX'],
   de:['german','de-DE'],it:['italian','it-IT'],
   pt:['portuguese','pt-PT'],'pt-BR':['brazilian','pt_BR'],
   ja:['japanese','ja-JP'],ko:['koreana','ko-KR'],
   'zh-Hans':['schinese','zh-CN','zh-SG','zh-Hans-TW'],
   'zh-Hant':['tchinese','zh-TW','zh-HK','zh-Hant']
 };
 for(const [name,aliases] of Object.entries(cases)){
   const t=(await import('./src/locales/'+name+'.js')).default;
   for(const lang of aliases){
     assert.equal(await resolveMessages({Settings:{GetCurrentLanguage:async()=>lang}},'en'),t,lang);
     assert.equal(await resolveMessages(null,lang),t,lang);
   }
   assert.deepEqual(Object.keys(t).sort(),Object.keys(en).sort());
   const params=s=>(s.match(/\{\w+\}/g)??[]).sort();
   for(const key in en){
     assert.ok(t[key].trim().length>0);
     assert.deepEqual(params(t[key]),params(en[key]),name+' '+key);
   }
   assert.notEqual(t.drainInfo,t.drainOff);
   assert.notEqual(t.profileHint,t.profileOff);
   assert.doesNotMatch(t.profileHint,/Legion R/);
   assert.deepEqual(params(t.trend),["{from}","{to}"]);
   for(const total of [0,1,7]){
     const text=describe({...fresh('v',0,total),plugs:3,ms:7200000},day,t);
     assert.doesNotMatch(text.count+text.suggestion,/[{}]|undefined/);
     assert.deepEqual(text.rows,[
       {label:t.days,value:1,target:14},{label:t.plugs,value:3,target:15},{label:t.hours,value:2,target:20}
     ]);
     assert.equal(text.suggestion,t.historyWhy);
     assert.notEqual(t.silent,t["low-power"]);
     assert.equal(new Set([t.steamHint,t.silentHint,t.bannerHint]).size,3);
     assert.notEqual(t.ecoHint,t.ecoOff);
   }
   assert.equal(describe({...fresh('v',0),plugs:15,ms:72000000},14*day,t).suggestion,t.ready);
 }
});

import {monitor,observeProfile,eligibility} from './src/signals.js';
test('one silent banner per observed connection, no startup, manual repeats, renegotiation or sleep',()=>{
 const m=monitor();
 const seq=[3,3,2,3,2,3,0,3,1,1,3,3,2,3,1,2,3,3,2,3];
 const notices=seq.flatMap((ac,i)=>m.update(ac,.8,i*1000,i*1000).banner?[i]:[]);
 assert.deepEqual(notices,[3,10,16]);
 const n=monitor();
 n.update(2,.8,0,0);
 assert.equal(n.update(3,.8,60000,1000).banner,false);
});
test('only sustained losses over a full 5 minutes, once per plug, normal and slow AC',()=>{
 const m=monitor();
 let now=0;
 function check(level,ac=2,dt=10000){now+=dt;return m.update(ac,level,now,now)}
 for(let i=0;i<34;i++)assert.equal(check(.8).drain,false);
 for(let i=0;i<46;i++)assert.equal(check(i===20?.73:.8).drain,false);
 check(.8,1);
 for(let i=0;i<30;i++)assert.equal(check(.8-i*.001,2+i%2).drain,false);
 assert.equal(check(.77).drain,true);
 for(let i=1;i<=35;i++)assert.equal(check(.77-i*.001).drain,false);
 check(.72,1);
 for(let i=0;i<60;i++)assert.equal(check(i<30?.8:.76).drain,false);
 check(.72,1);
 for(let i=0;i<31;i++)assert.equal(check(.80-i*.001,3).drain,i===30);
});
test('no trend across suspend, unplugging, invalid samples, unknown power or clock changes',()=>{
 for(const [ac,level,dt,dm] of [[1,.8,1,1],[0,.8,1,1],[3,-.5,1,1],[2,NaN,1,1],[3,80,1,1],[3,.8,30000,30000],[3,.8,9000,1]]){
   const m=monitor();
   for(let i=0;i<=20;i++)m.update(2,.85-i*.001,i*10000,i*10000);
   m.update(ac,level,200000+dt,200000+dm);
   for(let i=1;i<=20;i++)assert.equal(m.update(2,.8-i*.001,200000+dt+i*10000,200000+dm+i*10000).drain,false);
 }
});
test('profile confirmation ignores initial readings, unknown values and one-sample flicker',()=>{
 const changed=observeProfile();
 assert.deepEqual(['custom','performance','custom','low-power','low-power','low-power','balanced','balanced',null,'foo','custom','custom'].map(changed),
   [false,false,false,false,true,false,false,true,false,false,false,false]);
});
test('only running local downloads, no game, AC required',()=>{
 const d={update_appid:42,update_state:"Downloading",paused:false};
 assert.equal(eligibility(3,[],d),"readyScreen");
 assert.equal(eligibility(2,[],{...d,update_state:"Installing"}),"readyScreen");
 assert.equal(eligibility(1,[],d),"needAC");
 assert.equal(eligibility(0,[],d),"needAC");
 for(const apps of [[{}],null]) assert.equal(eligibility(2,apps,d),"closeGame");
 for(const o of [null,{...d,paused:true},{...d,update_state:"None"},{...d,update_appid:0},{...d,update_is_upload:true}])
   assert.equal(eligibility(2,[],o),"needDownload");
});
test('real bundle only emits a silent toast once, preserves counters, restores Steam on disable',async()=>{
 const notices=[];
 let pulse;
 const store=window.SystemPowerStore;
 store.m_eACState=1;store.m_flBatteryLevel=.80;
 window.setInterval=f=>{pulse=f;return 0};
 SP_REACT.useState=x=>[x,()=>{}];
 SP_REACT.useEffect=()=>{};
 window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit.connect=()=>({
   _version:2,toaster:{toast:msg=>notices.push(msg)},useQuickAccessVisible:()=>true,callable:()=>async()=>null
 });
 const plugin=(await import('./dist/index.js?powered')).default();
 await new Promise(r=>setImmediate(r));
 const row=()=>plugin.content.type().props.children[0].props.children.props;
 assert.equal(row().selectedOption,'silent');
 row().onChange({data:'banner'});
 store.m_eACState=3;store.OnBatteryStateChanged();store.ShowConnectedSlowDetails();
 store.m_eACState=2;pulse();store.m_eACState=3;store.OnBatteryStateChanged();
 assert.equal(notices.length,1);assert.equal(notices[0].playSound,false);
 assert.equal(notices[0].body,en.slowNotice);
 store.m_eACState=1;pulse();store.m_eACState=3;store.OnBatteryStateChanged();
 assert.equal(notices.length,2);
 row().onChange({data:"silent"});
 store.m_eACState=1;pulse();store.m_eACState=3;store.OnBatteryStateChanged();
 assert.equal(notices.length,2);
 row().onChange({data:"steam"});assert.equal(Object.hasOwn(store,"ShowConnectedSlowDetails"),false);
 plugin.onDismount();
});

test('a steady two-point fall at the exact threshold qualifies but a small fall does not',()=>{
 for(const delta of [.02,.019]){
  const m=monitor();
  for(let i=0;i<=30;i++)assert.equal(m.update(2,.8-delta*i/30,i*10000,i*10000).drain,delta===.02&&i===30);
 }
});
import {downloadSession,readyForScreen,limits} from "./src/downloads.js";

function job(appid,fields={}) {
 return {appid,queue_index:0,active:true,completed:false,completed_time:0,paused:false,
   deferred_time:0,update_result:0,update_error:"",...fields};
}
const queuedJob=id=>job(id,{queue_index:1,active:false});
const doneJob=id=>job(id,{queue_index:-1,active:false,completed:true,completed_time:100});
function snap(id=1,items=[job(id)],state=id?"Downloading":"None") {
 return {ac:2,online:true,apps:[],suspending:false,canSleep:true,items,
   overview:{remote_client_id:"0",update_appid:id,update_state:state,paused:false,update_is_upload:false}};
}
function run(duration="until",after="sleep"){
 const queue=downloadSession(duration,after);
 let tick=-2500;
 return (s,dt=2500)=>{tick+=dt;return queue.check(s,tick,tick)};
}
test("all queued apps must finish including staging, new jobs restart the 60 second hold",()=>{
 const check=run(), waiting=queuedJob(2), scheduled=job(3,{active:false,deferred_time:10000,queue_index:-1});
 assert.equal(check(snap(1,[job(1),waiting,scheduled])),"run");
 for(let i=0;i<5;i++)assert.equal(check(snap(0,[doneJob(1),waiting])),"run");
 for(const phase of ["Downloading","Installing","Verifying","Finalizing"])
    assert.equal(check(snap(2,[job(2)],phase)),"run");
 const done=snap(0,[doneJob(2),scheduled]);
 for(let i=0;i<24;i++)assert.equal(check(done),"run");
 assert.equal(check(snap(4)),"run");
 for(let i=0;i<24;i++)assert.equal(check(snap(0,[doneJob(4)])),"run");
 assert.equal(check(snap(0,[doneJob(4)])),"sleep");
});
test("ambiguous pending jobs, duplicates and invalid completion timestamps prevent sleep",()=>{
 for(const bad of [undefined,-1,null,"0",false,NaN]) {
   const pending={...queuedJob(2),deferred_time:bad};
   const check=run();
   assert.equal(readyForScreen(snap(1,[job(1),pending]),"sleep"),"noSession");
   assert.equal(check(snap()),"run");
   assert.equal(check(snap(0,[doneJob(1),pending])),"stop");
   assert.equal(check(snap(0,[doneJob(1)])),"stop");
 }
 for(const invalid of [true,"100",Infinity,0,-1]) {
   const check=run();
   assert.equal(check(snap()),"run");
   assert.equal(check(snap(0,[{...doneJob(1),completed_time:invalid}])),"stop");
 }
 assert.equal(readyForScreen(snap(1,[job(1),job(1)]),"sleep"),"noSession");
 const scheduled={...queuedJob(2),deferred_time:50000};
 assert.equal(readyForScreen(snap(1,[job(1),scheduled]),"sleep"),"readyScreen");
});
test("a fresh pending job gets a new handoff deadline after the idle countdown",()=>{
 const check=run();
 assert.equal(check(snap()),"run");
 assert.equal(check(snap(0,[queuedJob(1)])),"run");
 for(let i=0;i<23;i++)assert.equal(check(snap(0,[doneJob(1)])),"run");
 for(let i=0;i<24;i++)assert.equal(check(snap(0,[queuedJob(2)])),"run");
 assert.equal(check(snap(2)),"run");
 for(let i=0;i<24;i++)assert.equal(check(snap(0,[doneJob(2)])),"run");
 assert.equal(check(snap(0,[doneJob(2)])),"sleep");
});
test("cancellation, queue loss, errors and pauses disarm sleep",()=>{
 for(const bad of [snap(0,[]),snap(0,[job(1,{active:false,queue_index:-1})]),
      snap(0,[job(1,{paused:true})]),snap(0,[{...doneJob(1),update_error:'disk'}]),
      snap(0,[{...doneJob(1),update_result:4}]),snap(0,[{...doneJob(1),completed_time:0}]),
      snap(1,[job(1,{update_result:15})]),snap(1,[job(1)],'Failed'),snap(0,[null]),
      {...snap(),items:null}, {...snap(),online:false},{...snap(),apps:[1]},{...snap(),ac:1}]){
   const check=run();
   assert.equal(check(snap()),"run");
   assert.equal(check(bad),"stop");
   assert.equal(check(snap(0,[doneJob(1)])),"stop");
 }
 const check=run();
 assert.equal(check(snap(1,[job(1),queuedJob(2)])),"run");
 assert.equal(check(snap(0,[doneJob(1)])),"stop");
});
test("sleep is disarmed by loss of AC or network, manual suspend, games and long gaps at the last tick",()=>{
 for(const changes of [{canSleep:false},{online:false},{apps:[1]},{suspending:true},{ac:1},{ac:0},
  {overview:{...snap().overview,remote_client_id:'42'}},{overview:{...snap().overview,paused:true}},{}]){
   const check=run(), done=snap(0,[doneJob(1)]);
   check(snap());
   for(let i=0;i<24;i++)assert.equal(check(done),"run");
   assert.equal(check({...done,...changes},Object.keys(changes).length?2500:15000),"stop");
 }
});
test("elapsed duration returns to the display, never sleeps on timeout, no hidden one-hour cutoff",()=>{
 assert.deepEqual(limits,["until","30","60","120","240"]);
 for(const limit of limits){
   const check=run(limit), seconds=limit==="until"?18000:Number(limit)*60;
   const active=snap();
   for(let t=0;t<seconds;t+=10)assert.equal(check(active,10000),"run");
   assert.equal(check(active,10000),limit==="until"?"run":"stop");
 }
 const check=run("until","display");
 assert.equal(check({...snap(),canSleep:false}),"run");
 assert.equal(check(snap(0,[doneJob(1)])),"stop");
 assert.notEqual(readyForScreen({...snap(),canSleep:false},"sleep"),"readyScreen");
});
test("real unified panel defaults, cancellation, delayed sleep, backend acknowledgement and last-second changes",async t=>{
 const calls=[], timers=new Map(), restoreWarnings=[];
 let modal,seq=0,now=1000000,scenario,sleeps=0;
 t.mock.method(Date,"now",()=>now); t.mock.method(performance,"now",()=>now);
 window.setInterval=()=>0;
 window.setTimeout=f=>{timers.set(++seq,f);return seq};
 window.clearTimeout=id=>timers.delete(id);
 window.SystemPowerStore.m_eACState=2;
 window.SystemNetworkStore={hasNetworkConnection:true,hasSteamConnection:true,hasInternetConnection:true};
 window.SuspendResumeStore={suspending:false,RequestSleep:()=>{sleeps++;calls.push("sleep")}};
 function publish(s){
   window.downloadsStore={LocalDownloadOverview:s.overview,m_DownloadItems:new Map([["0",s.items],["456",[job(999)]]])};
 }
 publish(snap());window.downloadsStore.LocalDownloadOverview.paused=true;
 window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit.connect=()=>({
   _version:2,useQuickAccessVisible:()=>true,toaster:{toast:msg=>restoreWarnings.push(msg.body)},callable:name=>async (arg,eco)=>{
     if(name==="display_session"){
       assert.equal(eco,arg==="until"?scenario!=="wake":undefined);
       calls.push(arg);
     }
     if(arg==="finish" && scenario==="race")publish(snap(2));
     if(arg==="finish" && scenario==="lost")return false;
     if(arg==="finish" && scenario==="failedRestore")throw Error("restore");
     return true;
   }
 });
 globalThis.DFL={Router:{RunningApps:[]},Navigation:{CloseSideMenus(){}},showModal:m=>{modal=m;return {Close(){}}}};
 let effect=()=>{};
 SP_REACT.useEffect=f=>effect(f);
 // esbuild captures React's hooks at module load. Override individual
 // settings only in the configuration dialog, before starting any session.
 const choices=new Map(),savedUseState=SP_REACT.useState;
 SP_REACT.useState=x=>[choices.has(x)?choices.get(x):x,v=>choices.set(x,v)];
 const plugin=(await import('./dist/index.js?screen')).default();
 SP_REACT.useState=savedUseState;
 await new Promise(r=>setImmediate(r));
 const button=plugin.content.type().props.children.at(-1).props.children.props;
 button.onClick();
 const setupDisabled=modal.type(modal.props).props;
 assert.equal(setupDisabled.bOKDisabled,true);
 assert.equal(setupDisabled.strDescription.props.children[0],en.needDownload);
 const inputs=setupDisabled.strDescription.props.children;
 inputs[1].props.onChange({data:"30"});
 inputs[2].props.onChange({data:"display"});
 inputs[3].props.onChange(false);
 const timed=modal.type(modal.props).props.strDescription.props.children;
 choices.clear();
 assert.equal(timed[1].props.description,en.endHint);
 assert.equal(timed[2].props.description,en.restoreHint);
 assert.equal(timed[3].props.description,en.ecoOff);
 assert.equal(timed[3].props.checked,false);
 assert.deepEqual(calls,[]);
 const advance=async()=>{
   const [id,f]=timers.entries().next().value;
   now+=2500;timers.delete(id);f();await new Promise(r=>setImmediate(r));
 };
 for(scenario of ["pause","wake","lost","failedRestore","race","complete","unload"]){
   publish(snap());
   button.onClick();
   const setup=modal.type(modal.props);
   assert.equal(setup.props.bOKDisabled,false);
   const fields=setup.props.strDescription.props.children;
   assert.equal(fields[1].props.selectedOption,"until");
   assert.equal(fields[2].props.selectedOption,"sleep");
   assert.equal(fields[3].props.checked,true);
   assert.equal(fields[3].props.label,en.eco);
   assert.equal(fields[1].props.description,en.untilHint);
   assert.equal(fields[2].props.description,en.sleepHint);
   assert.equal(fields[3].props.description,en.ecoHint);
   setup.props.onOK();
   assert.deepEqual(calls,[]);
   await advance();
   const cleanups=[];
   effect=f=>cleanups.push(f());
   assert.equal(modal.props.eco,true);
   const wake=modal.type({...modal.props,eco:scenario!=="wake",closeModal:()=>{}});
   effect=()=>{};
   assert.deepEqual(calls,[]);
   await advance(); await advance();
   assert.deepEqual(calls,["until","pulse"]);
   if(scenario==="pause"){window.downloadsStore.LocalDownloadOverview.paused=true;await advance()}
   else if(scenario==="wake")wake.props.onCancel();
   else if(scenario==="unload")plugin.onDismount();
   else {
     publish(snap(0,[doneJob(1)]));
     for(let i=0;i<24;i++)await advance();
     assert.equal(calls.includes("sleep"),false);
     await advance();
     assert.deepEqual(calls.slice(26),scenario==="complete"?["finish","sleep"]:["finish"]);
   }
   cleanups.forEach(f=>f());
   if(["wake","pause","unload"].includes(scenario))assert.deepEqual(calls,["until","pulse","stop"]);
   assert.equal(timers.size,0);
   calls.length=0;
 }
 assert.equal(sleeps,1);
 assert.deepEqual(restoreWarnings,[en.restoreError]);
});

test("Panel on another model exposes the alert options, explains the charge restriction, hides profile and screen",async()=>{
 const effects=[];
 SP_REACT.useState=x=>[x?.status==="checking"?{status:"model"}:x,()=>{}];
 SP_REACT.useEffect=f=>effects.push(f);
 localStorage.setItem("legion-power.mute.v1","off");
 const plugin=(await import('./dist/index.js?otherModel')).default();
 await new Promise(r=>setImmediate(r));
 const panel=plugin.content.type();
 assert.equal(panel.props.title,en.alerts);
 const rows=panel.props.children.filter(Boolean).map(r=>r.props.children.props);
 assert.deepEqual(rows.map(r=>r.label),[en.slow,en.drain,en.limit]);
 assert.equal(rows[0].selectedOption,"steam");
 assert.equal(rows[2].disabled,true);
 assert.match(rows[2].description,/Legion Go S 83N6/);
 plugin.onDismount();
});
test("an idle handoff without success times out safely, even with no duration limit",()=>{
 const check=run(), pending=snap(0,[queuedJob(1)]);
 assert.equal(check(snap()),"run");
 for(let i=0;i<24;i++)assert.equal(check(pending),"run");
 assert.equal(check(pending),"stop");
 assert.notEqual(readyForScreen({...snap(),items:[null]},"sleep"),"readyScreen");
});

test("the five-minute comparison waits for complete data and survives ticks between samples",()=>{
 const m=monitor();
 const at=(s,v,ac=2)=>m.update(ac,v,s*1000,s*1000);
 for(let i=0;i<30;i++)assert.equal(at(i*10,i<10?.79:.81).range,null);
 assert.deepEqual(at(300,.81).range,[79,81]);
 assert.deepEqual(at(309,.81).range,[79,81]);
 // Nonuniform sample intervals must not make a mature window flicker.
 assert.deepEqual(at(312,.81).range,[79,81]);
 assert.deepEqual(at(320,.81).range,[79,81]);
 assert.equal(at(350,.80).range,null);
 for(let i=1;i<=30;i++)at(350+i*10,.80);
 assert.equal(at(651,.80,1).range,null);
 assert.equal(at(652,.80).range,null);
});
test("disabled detection cannot use up the one alert available for this connection",()=>{
 const m=monitor();
 const step=(i,on)=>m.update(2,.8-i*.001,i*10000,i*10000,on).drain;
 for(let i=0;i<=30;i++)assert.equal(step(i,false),false);
 assert.equal(step(31,true),true);
 assert.equal(step(32,false),false);
 assert.equal(step(33,true),false);
});
test("French panel distinguishes toggle states, an observed rise, and a sustained drain",async t=>{
 let now=1000000,tick,limit=false;
 const notices=[];
 t.mock.method(Date,"now",()=>now);
 t.mock.method(performance,"now",()=>now);
 const store={m_bHasBattery:true,m_eACState:2,m_flBatteryLevel:.79};
 window.SystemPowerStore=store;
 window.setInterval=f=>{tick=f;return 0};
 window.navigator={language:"fr"};
 window.SteamClient.Settings={GetCurrentLanguage:async()=>"french"};
 window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit.connect=()=>({
   _version:2,useQuickAccessVisible:()=>true,toaster:{toast:msg=>notices.push(msg.body)},
   callable:name=>async()=>name==="power_profile"?"balanced":null
 });
 for(const key of ["mute","drain","profile"])localStorage.setItem("legion-power."+key+".v1","off");
 SP_REACT.useState=x=>[x?.status==="checking"?{status:"ok",enabled:limit}:x,()=>{}];
 SP_REACT.useEffect=()=>{};
 const plugin=(await import("./dist/index.js?trends")).default();
 t.after(()=>plugin.onDismount());
 await new Promise(r=>setImmediate(r));
 const rows=()=>plugin.content.type().props.children.filter(Boolean).map(r=>r.props.children.props);
 const [,drain,battery,profile]=rows();
 assert.equal(drain.checked,false);
 assert.match(words(drain.description),/^Aucune alerte/);
 assert.equal(profile.checked,false);
 assert.match(words(profile.description),/^Aucun bandeau/);
 assert.match(battery.description,/100\s%/);
 limit=true;
 drain.onChange(true);
 profile.onChange(true);
 await new Promise(r=>setImmediate(r));
 assert.equal(rows()[1].checked,true);
 assert.match(words(rows()[1].description),/2\spoints en 5\smin.*Une seule par branchement/);
 assert.match(rows()[2].description,/80\s%/);
 assert.equal(rows()[3].checked,true);
 assert.match(words(rows()[3].description),/4\ss\..*Profil actuel.*Équilibré/);
 const sample=level=>{now+=10000;store.m_flBatteryLevel=level;tick()};
 for(let i=1;i<30;i++)sample(.79+i*.02/30);
 assert.equal(words(rows()[1].description),fr.drainInfo);
 sample(.81);
 assert.match(words(rows()[1].description),/5 dernières minutes\s: 79\s%\s→\s81\s%/);
 assert.deepEqual(notices,[]);
 for(let i=1;i<=35;i++)sample(.81-i*.001);
 assert.equal(notices.length,1);
 assert.match(notices[0],/^Alerte de décharge.*5 dernières minutes\s: \d+\s%\s→\s\d+\s%/);
 drain.onChange(false);
 profile.onChange(false);
 assert.equal(words(rows()[1].description),fr.drainOff);
 assert.match(words(rows()[3].description),/^Aucun bandeau.*Profil actuel.*Équilibré/);
});

test("an initialization failure retries without losing or double counting pending dialogs",async t=>{
 let now=1000000,tick,tries=0;
 t.mock.method(Date,"now",()=>now);
 t.mock.method(performance,"now",()=>now);
 const key="legion-power.observation.v2";
 localStorage.setItem("legion-power.mute.v1","on");
 localStorage.setItem("legion-power.alert.v1","silent");
 localStorage.setItem(key,JSON.stringify(fresh("3/4/5",now,4)));
 class Store {
   m_bHasBattery=true; m_eACState=2;
   ShowConnectedSlowDetails(){}
   OnBatteryStateChanged(){this.ShowConnectedSlowDetails()}
 }
 const store=window.SystemPowerStore=new Store();
 window.setInterval=f=>{tick=f;return 0};
 window.navigator={language:"en"};
 window.SteamClient.Settings={GetCurrentLanguage:async()=>"english"};
 window.SteamClient.System.GetSystemInfo=async()=>{
   if(++tries===1) throw Error("not ready");
   return {sOSVersionId:"3",sOSBuildId:"4",nSteamVersion:5};
 };
 SP_REACT.useState=x=>[x,()=>{}];SP_REACT.useEffect=()=>{};
 const p=(await import("./dist/index.js?retry")).default();
 t.after(()=>p.onDismount());
 await new Promise(r=>setImmediate(r));
 const field=()=>p.content.type().props.children[0].props.children.props;
 store.OnBatteryStateChanged();
 field().onChange({data:"banner"});
 assert.ok(field().description.includes(en.unavailable));
 now+=59000;tick();assert.equal(tries,1);
 now+=1000;tick();tick();
 await new Promise(r=>setImmediate(r));
 assert.equal(tries,2);
 assert.equal(JSON.parse(localStorage.getItem(key)).total,5);
 now+=60000;tick();
 assert.equal(tries,2);
 assert.equal(JSON.parse(localStorage.getItem(key)).total,5);
});
test("newest language wins, panel close does not refetch, unknown devices stop profile polling",async t=>{
 let now=2000000,tick,visible=true,reads=0;
 const languages=[],effects=[],notices=[];
 t.mock.method(Date,"now",()=>now);
 t.mock.method(performance,"now",()=>now);
 window.SteamClient.Settings={GetCurrentLanguage:()=>new Promise(r=>languages.push(r))};
 window.setInterval=f=>{tick=f;return 0};
 window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit.connect=()=>({
   _version:2,useQuickAccessVisible:()=>visible,toaster:{toast:msg=>notices.push(msg.body)},
   callable:name=>async()=>{
     if(name==="power_profile") {reads++;return null}
     if(name==="charge_status")return {status:"model"};
   }
 });
 SP_REACT.useState=x=>[x,()=>{}];SP_REACT.useEffect=f=>effects.push(f);
 const p=(await import("./dist/index.js?languages")).default();
 t.after(()=>p.onDismount());
 function draw(){
   effects.length=0;
   return p.content.type().props.children[0].props.children.props;
 }
 draw();const cleanups=effects.map(f=>f());
 assert.equal(languages.length,2);
 languages[1]("french");await new Promise(r=>setImmediate(r));
 languages[0]("english");await new Promise(r=>setImmediate(r));
 assert.equal(draw().label,fr.slow);
 const before=reads;
 for(let i=0;i<60;i++){now+=1000;tick()}
 assert.equal(reads,before);
 window.SystemPowerStore.m_eACState=3;
 now+=1000;tick();
 assert.deepEqual(notices,[fr.slowNotice]);
 cleanups.forEach(f=>f?.());
 visible=false;draw();effects[1]();
 assert.equal(languages.length,2);
});
