// Observe transitions in Steam's cached state. A manually opened dialog does
// not change AC state. Unknown samples and resume never re-arm a notification.
export function monitor() {
  let plugged, banner=false, drain=false, last, samples=[];
  const median=(s)=>s.map(x=>x.level).sort((a,b)=>a-b)[1];
  function update(ac,level,time,mono,watchDrain=true) {
    const out={banner:false,drain:false,range:/** @type {number[]|null} */ (null)};
    const gap=last && (time<last.time || time-last.time>25000 ||
      mono<last.mono || Math.abs(time-last.time-(mono-last.mono))>2000);
    last={time,mono};
    if(ac===1) {plugged=1;banner=false;drain=false}
    if(ac===3 && (plugged===1 || plugged===2) && !banner && !gap) {
      banner=true;
      out.banner=true;
    }
    if(ac===2 || ac===3) plugged=ac;
    if(gap || ![2,3].includes(ac) || !Number.isFinite(level) || level<0 || level>1) {
      samples=[];
      if(![2,3].includes(ac) || !Number.isFinite(level) || level<0 || level>1) return out;
    }
    if(!samples.length || time-samples[samples.length-1].time>=10000)
      samples.push({time,level:level*100});
    // A sliding 5 minute baseline with medians at both ends and the middle.
    // Advance the window only with a new sample. Never label partial data.
    const end=samples[samples.length-1];
    while(samples.length>1 && end.time-samples[1].time>=300000) samples.shift();
    const start=samples[0];
    if(end.time-start.time<300000 || samples.length<15) return out;
    const i=Math.floor(samples.length/2);
    // Keep smooth endpoints so an even 2-point loss in exactly 5 min qualifies.
    // Replace outliers with their local median to exclude one-sample jumps.
    const robust=(sample,group)=>{
      const mid=median(group);
      return Math.abs(sample.level-mid)<=0.2?sample.level:mid;
    };
    const a=robust(start,samples.slice(0,3)), m=median(samples.slice(i-1,i+2));
    const b=robust(end,samples.slice(-3));
    out.range=[Math.round(a),Math.round(b)];
    if(watchDrain && !drain && a-b>=2-1e-5 && a-m>=0.4 && m-b>=0.4 && end.level<=b+0.2) {
      drain=true;
      out.drain=true;
    }
    return out;
  }
  return {update};
}

const stages=new Set(["Validating","Preallocating","Downloading","Updating","Preloading",
  "Patching","Unpacking","Installing","Verifying","Finalizing","Transferring"]);
export function eligibility(ac,apps,overview) {
  if(ac!==2 && ac!==3) return "needAC";
  if(!Array.isArray(apps) || apps.length) return "closeGame";
  if(!overview || overview.paused!==false || overview.update_is_upload ||
    !(overview.update_appid>0) || !stages.has(overview.update_state)) return "needDownload";
  return "readyScreen";
}
export const profiles=["low-power","balanced","performance","custom"];
export function observeProfile() {
  let previous,seen;
  return (value)=>{
    const profile=profiles.includes(value)?value:null;
    const changed=!!profile && !!previous && previous!==profile && profile===seen;
    seen=profile;
    if(!previous || changed || !profile) previous=profile;
    return changed;
  };
}
