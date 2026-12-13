import en from "./locales/en.js";
import {messages, resolveMessages} from "./language.js";
import {compatible,suppress} from "./filter.js";
import {monitor,observeProfile,profiles} from "./signals.js";
import {fresh, version, restore, sample, blocked, describe, ready} from "./observation.js";
import {toaster} from "@decky/api";

const pref="legion-power.mute.v1", key="legion-power.observation.v2";
const alert="legion-power.alert.v1", discharge="legion-power.drain.v1", badge="legion-power.profile.v1";
type Mode="steam"|"banner"|"silent";
type T=typeof en;

function formatTrend(t:T,[from,to]:number[]) {
  return t.trend.replace("{from}",String(from)).replace("{to}",String(to));
}

export function track(readProfile:()=>Promise<string|null>) {
  const steam=window as any;
  let hook:ReturnType<typeof suppress>=null, store:any, disposed=false;
  let state:ReturnType<typeof fresh>|undefined, prev:any, lastWrite=0;
  let mode:Mode="steam", failed=false, pending=0, drain=false, profileToast=false;
  let lang=messages(window.navigator?.language), languageRequest=0;
  let panelOpen=false, deviceSupported=true, initializing=false, retryAt=0;
  let profile:string|null|undefined, reading=false, lastProfile=0;
  let range:number[]|null=null, next=0;
  const power=monitor(), changed=observeProfile();
  const listeners=new Set<()=>void>();
  const hasHistory=()=>!!state && valid() && !failed && mode!=="steam";
  const notify=()=>listeners.forEach(f=>f());
  function say(body:string) {
    if(disposed) return;
    try {toaster.toast({title:"Legion Power",body,duration:4000,expiration:5000,
      playSound:false,showNewIndicator:false,critical:false,showToast:true})} catch {}
  }
  function profileName(t:T) {
    if(profile===undefined) return t.checking;
    return profile ? t[profile as "low-power"|"balanced"|"performance"|"custom"] : t.noProfile;
  }
  async function pollProfile() {
    if(!deviceSupported || disposed || reading) return;
    reading=true; lastProfile=Date.now();
    try {
      const current=await readProfile().catch(()=>null);
      if(disposed || !deviceSupported) return;
      const previous=profile;
      profile=current && profiles.includes(current)?current:null;
      if(changed(profile) && profileToast) say(lang.profile+" · "+profileName(lang));
      if(profile!==previous) notify();
    } finally {reading=false}
  }
  async function refreshLanguage(){
    const request=++languageRequest;
    const current=await resolveMessages(steam.SteamClient,window.navigator?.language);
    if(!disposed && request===languageRequest && current!==lang) {
      lang=current;
      notify();
    }
  }
  void refreshLanguage();
  // Fresh installs leave Steam alone. Upgrades keep silent filtering and history.
  try {
    const choice=localStorage.getItem(pref);
    const old=choice===null && JSON.parse(localStorage.getItem(key) || "null");
    if(choice==="on" || (typeof old?.id==="string" && Number.isSafeInteger(old?.since)))
      mode=localStorage.getItem(alert)==="banner"?"banner":"silent";
    drain=localStorage.getItem(discharge)==="on";
    profileToast=localStorage.getItem(badge)==="on";
  } catch { failed=true; }
  function save() {
    try {
      localStorage.setItem(pref,mode==="steam"?"off":"on");
      localStorage.setItem(alert,mode);
      localStorage.setItem(discharge,drain?"on":"off");
      localStorage.setItem(badge,profileToast?"on":"off");
      if(state) localStorage.setItem(key,JSON.stringify(state));
      lastWrite=Date.now();failed=false;
    } catch {failed=true}
  }
  function sense() {
    const s=steam.SystemPowerStore;
    const event=power.update(s?.m_bHasBattery?s.m_eACState:0,s?.m_flBatteryLevel,Date.now(),performance.now(),drain);
    range=event.range;
    if(event.banner && mode==="banner" && valid()) say(lang.slowNotice);
    if(event.drain && drain && range) say(lang.drain+" · "+formatTrend(lang,range));
  }
  function count() {
    sense();
    if (!state) {pending++;return}
    state=blocked(state,Date.now());
    prev=undefined;
    save();notify();
  }
  function valid() {return !!hook?.valid() && store===steam.SystemPowerStore}
  function apply() {
    hook?.();hook=null;prev=undefined;
    if(mode!=="steam") {
      store=steam.SystemPowerStore;
      hook=suppress(store,count);
    }
  }
  function restart() {
    if(state) state=fresh(state.id,Date.now(),state.total);
    prev=undefined;save();
  }
  function tick() {
    if(disposed) return;
    const now=Date.now();
    if(!state && mode!=="steam" && now>=retryAt) void init();
    if((profileToast || panelOpen) && (now<lastProfile || now-lastProfile>=2000)) void pollProfile();
    if(mode!=="steam" || drain || listeners.size) sense();
    if(now<next && next-now<=10000) return;
    next=now+10000;
    if(mode==="steam") {notify();return}
    if(!valid()) {
      if(hook) {hook();hook=null;restart()}
      if(store!==steam.SystemPowerStore || compatible(store)) apply();
      notify();return;
    }
    if(!state) return;
    const ac=store.m_eACState;
    if(!store?.m_bHasBattery || ![1,2,3].includes(ac)) {
      if(prev) restart();
      notify();return;
    }
    if(now<state.since || (prev && now<prev.now)) restart();
    const before=state.plugs;
    prev=sample(state,prev,ac,now,performance.now());
    if(before!==state.plugs || now-lastWrite>=60000) save();
    notify();
  }
  apply();
  async function init() {
    if(initializing || state || disposed) return;
    initializing=true;
    try {
      const id=version(await steam.SteamClient.System.GetSystemInfo());
      if(disposed) return;
      let saved;
      try {saved=JSON.parse(localStorage.getItem(key) || "null")} catch {}
      const now=Date.now();
      const restored=restore(saved,id,now);
      state=pending || mode==="steam" || (store && !valid())
        ? fresh(id,now,restored.total+pending) : restored;
      pending=0;
      save();
      tick();
    } catch {retryAt=Date.now()+60000}
    finally {initializing=false;if(!disposed) notify()}
  }
  void init();
  const timer=window.setInterval(tick,1000);
  return {
    subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}},
    mode:()=>mode, profileName, language:()=>lang,
    showPanel(){
      panelOpen=true;
      void refreshLanguage();
      if(!state) void init();
      void pollProfile();
      return ()=>{panelOpen=false};
    },
    setDeviceSupported(supported:boolean){deviceSupported=supported},
    available:()=>valid() || compatible(steam.SystemPowerStore),
    change(m:Mode){
      if(!["steam","silent","banner"].includes(m) || m===mode) return;
      const toggle=m==="steam" || mode==="steam";mode=m;
      if(toggle) {apply();restart()} else save();
      next=0;tick();notify();
    },
    drain:()=>drain, profileToast:()=>profileToast,
    setDrain(on:boolean){if(typeof on==="boolean"){drain=on;save();sense();notify()}},
    setProfile(on:boolean){if(typeof on==="boolean"){profileToast=on;save();void pollProfile();notify()}},
    trend:(t:T)=>drain && range && range[0]!==range[1] ? formatTrend(t,range) : "",
    hasHistory,
    history(t:T){
      return state && hasHistory() ? describe(state,Date.now(),t) : null;
    },
    text(t:T){
      if(!valid() && !compatible(steam.SystemPowerStore)) return t.incompatible;
      if(mode==="steam") return t.steamHint;
      const hint=mode==="banner"?t.bannerHint:t.silentHint;
      if(!valid()) return t.incompatible;
      if(failed || (!state && !initializing)) return hint+" "+t.unavailable;
      if(!state || !prev || !store.m_bHasBattery || ![1,2,3].includes(store.m_eACState)) return hint+" "+t.waiting;
      return ready(state,Date.now()) ? hint+" "+t.ready : hint;
    },
    close(){disposed=true;clearInterval(timer);save();hook?.();listeners.clear()}
  };
}
