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
 assert.match(describe(s,14*day),/turning the filter off/);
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
   setInterval:()=>0,__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit:{
   connect:()=>({_version:2,callable:()=>()=>{},useQuickAccessVisible:()=>true})}};
 globalThis.SP_JSX={jsx:(type,props)=>({type,props}),jsxs:(type,props)=>({type,props})};
 globalThis.SP_REACT={useState:x=>[x,()=>{}],useEffect:()=>{}};
 globalThis.DFL={};
 const start=(await import('./dist/index.js?lifecycle')).default;
 let plugin=start();
 await Promise.resolve();
 assert.equal(Object.hasOwn(store,"ShowConnectedSlowDetails"),false);
 plugin.content.type().props.children[0].props.children.props.onChange(true);
 store.OnBatteryStateChanged();
 plugin.onDismount();
 plugin=start();
 await Promise.resolve();
 const field=()=>plugin.content.type().props.children[0].props.children.props;
 assert.match(field().description,/1 dialog hidden/);
 field().onChange(false);
 assert.equal(field().checked,false);
 plugin.onDismount();
 plugin=start(); await Promise.resolve();
 assert.equal(field().checked,false);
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
 assert.match(describe(s,day,fr),/2 fenêtres masquées/);
 assert.match(describe({...s,plugs:15,ms:72000000},14*day,fr),/désactiver/);
});
test('frozen store, conflicting callback, unavailable dialog',()=>{
 class Store {ShowConnectedSlowDetails(){} OnBatteryStateChanged(){this.ShowConnectedSlowDetails()}}
 assert.equal(suppress(Object.freeze(new Store())),null);
 const store=new Store();
 const undo=suppress(store);
 store.OnBatteryStateChanged=()=>{};
 assert.equal(undo.valid(),false);
 undo();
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
 const [filter,battery]=render();
 assert.equal(filter.label,fr.mute);
 assert.equal(battery.label,fr.limit);
 assert.match(filter.description,/3 fenêtres masquées/);
 assert.match(filter.description,/4\/15/);
 assert.equal(filter.checked,true);
 assert.equal(filter.disabled,false);
 window.SteamClient.Settings.GetCurrentLanguage=async()=>'english';
 effects[1]();
 await new Promise(r=>setImmediate(r));
 assert.equal(render()[0].label,en.mute);
 plugin.onDismount();
 assert.deepEqual(JSON.parse(localStorage.getItem(key)),previous);
});
test('filter-only panel makes no backend calls',async()=>{
 const calls=[];
 window.__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit.connect=()=>({
   _version:2,callable:name=>{calls.push(name);throw Error(name)},useQuickAccessVisible:()=>true
 });
 const effects=[];
 SP_REACT.useState=x=>[x,()=>{}];
 SP_REACT.useEffect=f=>effects.push(f);
 const plugin=(await import('./dist/filter.js')).default();
 await Promise.resolve();
 const rows=plugin.content.type().props.children.filter(Boolean);
 assert.equal(rows.length,1);
 assert.equal(rows[0].props.children.props.label,en.mute);
 for(const effect of effects)effect();
 assert.deepEqual(calls,[]);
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
   for(const total of [0,1,7]){
     const text=describe({...fresh('v',0,total),plugs:3,ms:7200000},day,t);
     assert.doesNotMatch(text,/[{}]|undefined/);
     assert.ok(text.includes('3/15') && text.includes('2/20'));
   }
   assert.equal(describe({...fresh('v',0),plugs:15,ms:72000000},14*day,t),t.ready);
 }
});
