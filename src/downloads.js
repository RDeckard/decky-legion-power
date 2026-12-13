// A download overview being idle isn't evidence of success. Keep the local
// queue in memory only, independent of which remote Steam client is displayed.
import {eligibility} from "./signals.js";
export const limits=["until","30","60","120","240"];

function healthy(item) {
  return item && Number.isSafeInteger(item.appid) && item.appid>0 &&
    !item.paused && !item.update_error && [0,2,4].includes(item.update_result);
}
function queued(item) {
  return !!item && (item.active===true || (item.queue_index>=0 && item.deferred_time===0 && !item.completed));
}
function completed(item) {
  return healthy(item) && item.active===false && item.completed===true &&
    item.completed_time>0 && item.update_result===0;
}
function safe(s) {
  return !!s && [2,3].includes(s.ac) && Array.isArray(s.apps) && !s.apps.length &&
    s.online===true && s.suspending===false && s.overview?.remote_client_id==="0" &&
    s.overview.paused===false && s.overview.update_is_upload===false && Array.isArray(s.items);
}
export function readyForScreen(s,after) {
  const status=eligibility(s?.ac,s?.apps,s?.overview);
  if(status!=="readyScreen") return status;
  if(!safe(s) || (after==="sleep" && !s.canSleep)) return "noSession";
  const current=s.items.find(item=>item?.appid===s.overview.update_appid);
  if(!current?.active || !healthy(current) || !s.items.filter(queued).every(healthy)) return "noSession";
  return "readyScreen";
}

// A single-use session. Abort on any ambiguity. Wait through handoffs between
// items, and verify an idle period after every observed job reports success.
export function downloadSession(duration,after) {
  const waiting=new Set(), done=new Set();
  let started, last, lastMono, idle, gap, stopped=false;
  const abort=()=>{stopped=true;return "stop"};
  function check(s,now,mono) {
    if(stopped || !limits.includes(duration) || !["sleep","display"].includes(after) ||
      !safe(s) || (after==="sleep" && !s.canSleep)) return abort();
    if(started===undefined) {
      if(readyForScreen(s,after)!=="readyScreen") return abort();
      started=now;
    }
    if(last!==undefined && (now<last || now-last>11000 || mono<lastMono ||
        Math.abs(now-last-(mono-lastMono))>2000)) return abort();
    last=now;lastMono=mono;
    if(duration!=="until" && now-started>=Number(duration)*60000) return abort();
    const o=s.overview, busy=eligibility(s.ac,s.apps,o)==="readyScreen";
    const quiet=o.update_state==="None" && o.update_appid===0;
    if(!busy && !quiet) return abort();
    const rows=new Map();
    for(const item of s.items) {
      if(!item || rows.has(item.appid)) return abort();
      rows.set(item.appid,item);
      if(queued(item) || (busy && item.appid===o.update_appid && !completed(item))) {
        if(!healthy(item)) return abort();
        done.delete(item.appid);
        waiting.add(item.appid);
      }
    }
    if(busy && !rows.has(o.update_appid)) return abort();
    for(const id of waiting) {
      const row=rows.get(id);
      if(!healthy(row)) return abort();
      if(completed(row)) {waiting.delete(id);done.add(id)}
      else if(!queued(row) || row.completed) return abort();
    }
    for(const id of done) {
      const row=rows.get(id);
      if(row && !completed(row)) return abort();
    }
    if(busy || waiting.size || !done.size) {
      idle=undefined;
      if(busy) gap=undefined;
      else if(now-(gap??=now)>=60000) return abort();
      return "run";
    }
    if(after==="display") return abort();
    return now-(idle??=now)>=60000?"sleep":"run";
  }
  return {check,abort};
}
