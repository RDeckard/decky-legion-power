// A quiet overview alone cannot prove that the local queue finished.
import {eligibility} from "./signals.js";
export const limits=["until","30","60","120","240"];

function jobState(item) {
  if(typeof item.active!=="boolean" || typeof item.completed!=="boolean") return null;
  if(!item.active && !item.completed) {
    if(!Number.isSafeInteger(item.queue_index)) return null;
    if(item.queue_index<0) return "inactive";
    if(!Number.isSafeInteger(item.deferred_time) || item.deferred_time<0) return null;
    if(item.deferred_time>0) return "scheduled";
  }
  if(item.paused!==false || item.update_error) return null;
  if(item.completed) {
    return !item.active && item.update_result===0 &&
      Number.isSafeInteger(item.completed_time) && item.completed_time>0 ? "done" : null;
  }
  if(![0,2,4].includes(item.update_result)) return null;
  return item.active ? "active" : "waiting";
}

// Validate and classify each row once. A duplicate or ambiguous job cancels sleep.
function localQueue(s,after) {
  if(!s || ![2,3].includes(s.ac) || !Array.isArray(s.apps) || s.apps.length ||
     s.online!==true || s.suspending!==false || s.overview?.remote_client_id!=="0" ||
     s.overview.paused!==false || s.overview.update_is_upload!==false ||
     !Array.isArray(s.items) || (after==="sleep" && !s.canSleep)) return null;
  const rows=new Map();
  for(const item of s.items) {
    if(!Number.isSafeInteger(item?.appid) || item.appid<=0 || rows.has(item.appid)) return null;
    const state=jobState(item);
    if(!state) return null;
    rows.set(item.appid,state);
  }
  return rows;
}

export function readyForScreen(s,after) {
  const status=eligibility(s?.ac,s?.apps,s?.overview);
  if(status!=="readyScreen") return status;
  return localQueue(s,after)?.get(s.overview.update_appid)==="active" ? status : "noSession";
}

export function downloadSession(duration,after) {
  const waiting=new Set(), done=new Set();
  let started, last, lastMono, idle, gap, stopped=false;
  const abort=()=>{stopped=true;return "stop"};
  function check(s,now,mono) {
    if(stopped || !limits.includes(duration) || !["sleep","display"].includes(after)) return abort();
    const rows=localQueue(s,after);
    if(!rows) return abort();
    const o=s.overview, busy=eligibility(s.ac,s.apps,o)==="readyScreen";
    const current=rows.get(o.update_appid);
    if(started===undefined) {
      if(!busy || current!=="active") return abort();
      started=now;
    }
    if(last!==undefined && (now<last || now-last>11000 || mono<lastMono ||
        Math.abs(now-last-(mono-lastMono))>2000)) return abort();
    last=now;lastMono=mono;
    if(duration!=="until" && now-started>=Number(duration)*60000) return abort();
    if(busy ? !["active","waiting","done"].includes(current) :
       o.update_state!=="None" || o.update_appid!==0) return abort();

    for(const [id,state] of rows) {
      if(state==="active" || state==="waiting") {
        done.delete(id);
        waiting.add(id);
      } else if(state==="done") {
        if(waiting.delete(id)) done.add(id);
      } else if(done.has(id)) return abort();
    }
    for(const id of waiting)
      if(!["active","waiting"].includes(rows.get(id))) return abort();

    // Handoffs and the successful completion countdown have independent deadlines.
    if(busy) {
      idle=gap=undefined;
      return "run";
    }
    if(waiting.size || !done.size) {
      idle=undefined;
      return now-(gap??=now)>=60000 ? abort() : "run";
    }
    gap=undefined;
    if(after==="display") return abort();
    return now-(idle??=now)>=60000?"sleep":"run";
  }
  return {check,abort};
}
