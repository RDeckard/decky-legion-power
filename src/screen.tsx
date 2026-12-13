import {useEffect,useState} from "react";
import {toaster} from "@decky/api";
import {ConfirmModal,DropdownItem,ToggleField,Router,Navigation,showModal} from "@decky/ui";
import {downloadSession,limits,readyForScreen} from "./downloads.js";
import en from "./locales/en.js";

type T=typeof en;
type State="readyScreen"|"needAC"|"needDownload"|"closeGame"|"noSession";
type Action="sleep"|"display";
function snapshot() {
  const w=window as any;
  try {
    const d=w.downloadsStore, n=w.SystemNetworkStore, overview=d?.LocalDownloadOverview;
    return {
      ac:w.SystemPowerStore?.m_eACState, apps:Router?.RunningApps, overview,
      items:d?.m_DownloadItems?.get(overview?.remote_client_id),
      online:n?.hasNetworkConnection===true && n?.hasInternetConnection===true &&
        n?.hasSteamConnection===true && w.navigator?.onLine!==false,
      suspending:w.SuspendResumeStore?.suspending,
      canSleep:typeof w.SuspendResumeStore?.RequestSleep==="function"
    };
  } catch {return null}
}

export function screenController(send:(action:string,eco?:boolean)=>Promise<boolean>) {
  let dialog:ReturnType<typeof showModal>|undefined, disposed=false;
  let end:undefined|(()=>void), delay:number|undefined;
  function Wake({t,minutes,after,eco,closeModal}:{t:T,minutes:string,after:Action,eco:boolean,closeModal?:()=>void}) {
    useEffect(()=>{
      let alive=true, timer:number|undefined;
      const queue=downloadSession(minutes,after);
      const check=()=>queue.check(snapshot(),Date.now(),performance.now());
      const warn=(body:string)=>{
        if(disposed) return;
        try {toaster.toast({title:"Legion Power",body,playSound:false})}
        catch { /* Notification availability must not block cleanup. */ }
      };
      async function restore(action:"finish"|"stop") {
        try {return await send(action)}
        catch {warn(t.restoreError);return false}
      }
      const clear=()=>{
        alive=false;end=undefined;queue.abort();
        window.clearTimeout(timer);
      };
      const finish=()=>{
        if(!alive) return;
        clear();
        void restore("stop");
      };
      end=finish;
      async function pulse(start=false){
        if(!alive || disposed) return;
        const state=check();
        if(state==="stop") {
          finish();closeModal?.();return;
        }
        if(state==="sleep") {
          // Restore the output and release the idle inhibitor first. A timeout,
          // lost IPC, A/B or a new download while waiting always cancels sleep.
          const restored=await restore("finish");
          if(!alive || disposed) return;
          const sleep=restored===true && check()==="sleep";
          clear();
          if(sleep) {
            try {(window as any).SuspendResumeStore.RequestSleep()}
            catch {warn(t.noSession)}
          }
          closeModal?.();
          return;
        }
        const ok=await (start?send(minutes,eco):send("pulse")).catch(()=>false);
        if(!alive) return;
        if(!ok){
          finish();closeModal?.();
          if(start) warn(eco?t.ecoError:t.screenError);
          return;
        }
        timer=window.setTimeout(()=>void pulse(),2500);
      }
      timer=window.setTimeout(()=>void pulse(true),500);
      return finish;
    },[]);
    const wake=()=>{end?.();closeModal?.()};
    return <ConfirmModal closeModal={closeModal} strTitle={t.downloads} strDescription={t.readyScreen}
      strOKButtonText={t.restore} onCancel={wake} onOK={wake} bAlertDialog/>;
  }
  function Setup({t,closeModal}:{t:T,closeModal?:()=>void}) {
    const [minutes,setMinutes]=useState("until");
    const [after,setAfter]=useState<Action>("sleep");
    const [eco,setEco]=useState(true);
    const [,refresh]=useState(0);
    useEffect(()=>{
      const poll=window.setInterval(()=>refresh(x=>x+1),2000);
      return ()=>clearInterval(poll);
    },[]);
    const state=readyForScreen(snapshot(),after) as State;
    const ready=state==="readyScreen";
    function start() {
      if(disposed || !ready || readyForScreen(snapshot(),after)!=="readyScreen") return;
      window.clearTimeout(delay);
      delay=window.setTimeout(()=>{
        if(!disposed && !end && readyForScreen(snapshot(),after)==="readyScreen")
          dialog=showModal(<Wake t={t} minutes={minutes} after={after} eco={eco}/>);
      },350);
    }
    const labels=[t.until,"30 min","1 h","2 h","4 h"];
    return <ConfirmModal closeModal={closeModal} strTitle={t.downloads} bOKDisabled={!ready}
      strDescription={<div>{t[state]}
        <DropdownItem label={t.minutes} selectedOption={minutes}
          description={minutes==="until"?t.untilHint:t.endHint}
          rgOptions={limits.map((data,i)=>({data,label:labels[i]}))}
          onChange={o=>setMinutes(o.data)}/>
        <DropdownItem label={t.after} selectedOption={after}
          description={after==="sleep"?t.sleepHint:t.restoreHint}
          rgOptions={[{data:"sleep",label:t.sleep},{data:"display",label:t.restore}]}
          onChange={o=>setAfter(o.data)}/>
        <ToggleField label={t.eco} checked={eco} onChange={setEco}
          description={eco?t.ecoHint:t.ecoOff}/>
        </div>}
      strOKButtonText={t.screen.replace("…","")} onOK={start}/>;
  }
  return {
    open(t:T){
      if(disposed || end) return;
      Navigation.CloseSideMenus();
      dialog=showModal(<Setup t={t}/>);
    },
    close(){disposed=true;window.clearTimeout(delay);end?.();dialog?.Close?.()}
  };
}
