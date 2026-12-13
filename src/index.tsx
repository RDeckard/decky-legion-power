import {callable, definePlugin, useQuickAccessVisible} from "@decky/api";
import {PanelSection, PanelSectionRow, ToggleField, ButtonItem, DropdownItem, ConfirmModal, Navigation, showModal} from "@decky/ui";
import {useEffect, useState} from "react";
import {track} from "./tracker";

import {screenController} from "./screen";
import {messages} from "./language";

type Charge = {status:"ok"|"readonly"|"model"|"missing"|"checking", enabled?:boolean};
const getCharge = callable<[],Charge>("charge_status");
const setLimit = callable<[boolean],boolean>("set_limit");

export default definePlugin(() => {
  const tracker=track(callable<[],string|null>("power_profile"));
  const screens=screenController(callable<[string,boolean?],boolean>("display_session"));
  let historyDialog:ReturnType<typeof showModal>|undefined;
  function showHistory(t:ReturnType<typeof messages>) {
    const report=tracker.history(t);
    if(!report || historyDialog) return;
    Navigation.CloseSideMenus();
    const modal=showModal(<ConfirmModal bAlertDialog strTitle={t.history} strDescription={
      <div style={{lineHeight:1.35}}>
        <div style={{fontWeight:600,marginBottom:6}}>{report.count}</div>
        <div>{report.suggestion}</div>
        <div style={{margin:"16px 0"}}>
          {report.rows.map(({label,value,target})=>
            <div key={label} style={{marginBottom:12}}>
              <div style={{display:"flex",alignItems:"baseline",justifyContent:"space-between",gap:12}}>
                <span>{label}</span>
                <span style={{fontVariantNumeric:"tabular-nums",whiteSpace:"nowrap",fontWeight:600}}>{value} / {target}</span>
              </div>
              <div aria-hidden="true" style={{height:4,marginTop:5,background:"#ffffff24",borderRadius:3}}>
                <div style={{background:"#66c0f4",height:"100%",borderRadius:3,width:Math.min(100,100*value/target)+"%"}}/>
              </div>
            </div>)}
        </div>
        <div>{t.historyReset}</div>
      </div>
    }/>);
    historyDialog=modal;
    void modal.ClosedPromise.then(()=>{if(historyDialog===modal) historyDialog=undefined});
  }
  async function loadCharge():Promise<Charge> {
    try {
      const v=await getCharge();
      if(v?.status==="model" ||
        (["ok","readonly"].includes(v?.status) && typeof v?.enabled==="boolean")) return v;
    } catch { /* Treat a missing backend as unavailable. */ }
    return {status:"missing"};
  }
  function Panel() {
    const visible = useQuickAccessVisible();
    const [, refresh] = useState(0);
    useEffect(()=>tracker.subscribe(()=>refresh(n=>n+1)),[]);
    const [t,setMessages]=useState(messages(window.navigator?.language));
    const [charge,setCharge]=useState<Charge>({status:"checking"});
    const [busy,setBusy]=useState(false);
    const [error,setError]=useState<"failed"|"rejected"|null>(null);
    useEffect(()=>{
      let active=true;
      if(visible) void tracker.pollProfile();
      const timer=visible ? window.setInterval(()=>{if(!tracker.profileToast()) void tracker.pollProfile()},2500) : undefined;
      tracker.refreshLanguage()
        .then(value=>{if(active) setMessages(value)});
      return ()=>{active=false;clearInterval(timer)};
    },[visible]);
    useEffect(()=>{
      if(!visible || busy) return;
      let active=true;
      setError(null);
      setCharge({status:"checking"});
      loadCharge().then(v=>{if(active) setCharge(v)});
      return ()=>{active=false};
    },[visible]);
    const disabled=busy || charge.status!=="ok";
    async function change(on:boolean) {
      if(disabled || typeof on!=="boolean") return;
      setBusy(true);
      setError(null);
      try {
        const actual=await setLimit(on);
        // The backend already read back the firmware. Don't probe the battery twice.
        if(typeof actual!=="boolean") throw Error("Missing hardware confirmation");
        setCharge({status:"ok",enabled:actual});
        if(actual!==on) setError("rejected");
      } catch {
        setError("failed");
        setCharge(await loadCharge());
      } finally {setBusy(false)}
    }
    const detail=charge.status==="ok" ? (error?t[error]:charge.enabled?t.on:t.off) : t[charge.status];
    const otherModel=charge.status==="model";
    const history=tracker.hasHistory();
    const trend=tracker.trend(t);
    return <PanelSection title={otherModel ? t.alerts : "Legion Go S"}>
      <PanelSectionRow><DropdownItem label={t.slow} disabled={!tracker.available()} layout="below"
        bottomSeparator={history?"none":"standard"} description={tracker.text(t)} selectedOption={tracker.mode()}
        rgOptions={[{data:"steam",label:t.steam},{data:"banner",label:t.banner},{data:"silent",label:t.silent}]}
        onChange={o=>tracker.change(o.data)}/></PanelSectionRow>
      {history && <PanelSectionRow><ButtonItem layout="below" onClick={()=>showHistory(t)}>
        {t.history}…
      </ButtonItem></PanelSectionRow>}
      <PanelSectionRow><ToggleField label={t.drain} description={<span>
        {tracker.drain()?t.drainInfo:t.drainOff}
        {trend && <span style={{display:"block",marginTop:4,fontVariantNumeric:"tabular-nums"}}>{trend}</span>}
      </span>}
        checked={tracker.drain()} onChange={tracker.setDrain}/></PanelSectionRow>
      <PanelSectionRow><ToggleField label={t.limit}
        description={busy?t.checking:detail}
        disabled={disabled} checked={charge.enabled===true} onChange={change}/></PanelSectionRow>
      {!otherModel && <PanelSectionRow><ToggleField label={t.profileToast}
        description={<span>{tracker.profileToast()?t.profileHint:t.profileOff}
          <span style={{display:"block",marginTop:4}}>{t.current.replace("{profile}",tracker.profileName(t))}</span>
        </span>} checked={tracker.profileToast()}
        onChange={tracker.setProfile}/></PanelSectionRow>}
      {!otherModel && <PanelSectionRow><ButtonItem layout="below" label={t.downloads}
        description={charge.status==="missing"?t.noSessionSupport:t.downloadHint}
        disabled={charge.status==="checking" || charge.status==="missing"} onClick={()=>screens.open(t)}>{t.configure}</ButtonItem></PanelSectionRow>}
    </PanelSection>
  }
  return {
    name:"Legion Power",
    icon:<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor">
      <rect x="1" y="6" width="19" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="2"/>
      <path d="M22 10h2v4h-2zM11 7l-5 6h4l-1 4 6-7h-4z"/></svg>,
    content:<Panel/>, onDismount(){historyDialog?.Close();screens.close();tracker.close()}
  };
});
