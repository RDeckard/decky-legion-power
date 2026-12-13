import en from "./locales/en.js";
import {compatible,suppress} from "./filter.js";
import {fresh, version, restore, sample, blocked, describe} from "./observation.js";

const pref="legion-power.mute.v1", key="legion-power.observation.v2";
export function track() {
  const steam=window as any;
  let hook:ReturnType<typeof suppress>=null, store:any, disposed=false;
  let state:ReturnType<typeof fresh>|undefined, prev:any, lastWrite=0;
  // Fresh installs show Steam warnings until the user opts in. Versions
  // 0.2 and 0.3 recorded history but left the default "on" preference unset.
  let wanted=false, failed=false, pending=0;
  try {
    const choice=localStorage.getItem(pref);
    const old=choice===null && JSON.parse(localStorage.getItem(key) || "null");
    wanted=choice==="on" || (typeof old?.id==="string" && Number.isSafeInteger(old?.since));
  } catch { failed=true; }
  const listeners=new Set<()=>void>();
  const notify=()=>listeners.forEach(f=>f());
  function save() {
    if (!state) return;
    try {
      localStorage.setItem(pref,wanted?"on":"off");
      localStorage.setItem(key,JSON.stringify(state)); lastWrite=Date.now();failed=false}
    catch {failed=true}
  }
  function count() {
    if (!state) {pending++;return}
    state=blocked(state,Date.now());
    prev=undefined;
    save();notify();
  }
  function valid() {return !!hook?.valid() && store===steam.SystemPowerStore}
  function apply(on:boolean) {
    hook?.();hook=null;prev=undefined;wanted=on;
    if(on) {
      store=steam.SystemPowerStore;
      hook=suppress(store,count);
    }
  }
  function restart() {
    if(state) state=fresh(state.id,Date.now(),state.total);
    prev=undefined;save();
  }
  function tick() {
    if(!wanted || disposed) return;
    if(!valid()) {
      if(hook) {hook();hook=null;restart()}
      if(store!==steam.SystemPowerStore || compatible(store)) apply(true);
      notify();return;
    }
    if(!state) return;
    const ac=store.m_eACState, now=Date.now();
    if(!store.m_bHasBattery || ![1,2,3].includes(ac)) {
      if(prev) restart();
      notify();return;
    }
    if(now<state.since || (prev && now<prev.now)) restart();
    const before=state.plugs;
    prev=sample(state,prev,ac,now,performance.now());
    if(before!==state.plugs || now-lastWrite>=60000) save();
    notify();
  }
  apply(wanted);
  async function init() {
    try {
      const id=version(await steam.SteamClient.System.GetSystemInfo());
      if(disposed) return;
      let saved;
      try {saved=JSON.parse(localStorage.getItem(key) || "null")} catch {}
      const restored=restore(saved,id,Date.now());state=restored;
      if(pending || !wanted || (store && !valid())) state=fresh(id,Date.now(),restored.total+pending);
      save();tick();notify();
    } catch {failed=true;notify()}
  }
  void init();
  const timer=window.setInterval(tick,10000);
  return {
    subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}},
    active:valid,
    available:()=>valid() || compatible(steam.SystemPowerStore),
    change(on:boolean){
      if(typeof on!=="boolean") return;
      try {localStorage.setItem(pref,on?"on":"off")} catch {failed=true}
      apply(on);restart();tick();notify();
    },
    text(t:typeof en){
      if(!valid() && !compatible(steam.SystemPowerStore)) return t.incompatible;
      if(!wanted) return t.paused;
      if(!valid() || failed) return t.unavailable;
      if(!state || !prev || !store.m_bHasBattery || ![1,2,3].includes(store.m_eACState)) return t.waiting;
      return describe(state,Date.now(),t);
    },
    close(){disposed=true;clearInterval(timer);save();hook?.();listeners.clear()}
  };
}
