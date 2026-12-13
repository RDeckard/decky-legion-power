import {callable, definePlugin, useQuickAccessVisible} from "@decky/api";
import {PanelSection, PanelSectionRow, ToggleField} from "@decky/ui";
import {useEffect, useState} from "react";
import {track} from "./tracker";

import {messages, resolveMessages} from "./language";

declare const WITH_CHARGE:boolean;

type Charge = {status:"ok"|"readonly"|"model"|"missing"|"checking", enabled?:boolean};
const getCharge = WITH_CHARGE ? callable<[],Charge>("charge_status") : null;
const setLimit = WITH_CHARGE ? callable<[boolean],boolean>("set_limit") : null;

export default definePlugin(() => {
  const tracker=track();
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
      resolveMessages((window as any).SteamClient,window.navigator?.language)
        .then(value=>{if(active) setMessages(value)});
      return ()=>{active=false};
    },[visible]);
    useEffect(()=>{
      if(!getCharge || !visible || busy) return;
      let active=true;
      setCharge({status:"checking"});
      getCharge().then(v=>{
        if(!active) return;
        const valid=v?.status==="model" ||
          (["ok","readonly"].includes(v?.status) && typeof v?.enabled==="boolean");
        setCharge(valid?v:{status:"missing"});
      },()=>{if(active) setCharge({status:"missing"})});
      return ()=>{active=false};
    },[visible,busy]);
    const disabled=busy || charge.status!=="ok";
    async function change(on:boolean) {
      if(!setLimit || disabled || typeof on!=="boolean") return;
      setBusy(true);
      setError(null);
      try {
        const actual=await setLimit(on);
        if(actual!==on) setError("rejected");
      } catch {
        setError("failed");
      } finally {setBusy(false)}
    }
    const detail=charge.status==="ok" ? (error?t[error]:charge.enabled?t.on:t.off) : t[charge.status];
    return <PanelSection title="Legion Go S">
      <PanelSectionRow><ToggleField label={t.mute} disabled={!tracker.available()}
        description={tracker.text(t)} checked={tracker.active()} onChange={tracker.change}/></PanelSectionRow>
      {WITH_CHARGE && <PanelSectionRow><ToggleField label={t.limit}
        description={busy?t.checking:detail}
        disabled={disabled} checked={charge.enabled===true} onChange={change}/></PanelSectionRow>}
    </PanelSection>
  }
  return {
    name:"Legion Power",
    icon:<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor">
      <rect x="1" y="6" width="19" height="12" rx="3" fill="none" stroke="currentColor" strokeWidth="2"/>
      <path d="M22 10h2v4h-2zM11 7l-5 6h4l-1 4 6-7h-4z"/></svg>,
    content:<Panel/>, onDismount:tracker.close
  };
});
