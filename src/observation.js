import en from "./locales/en.js";
const DAY = 86400000;
const HOUR = 3600000;
export function version(info) {
  const {sOSVersionId:os,sOSBuildId:build,nSteamVersion:client}=info;
  if (!os || !build || !(client>0)) throw Error('version');
  return [os,build,client].join('/');
}
export function fresh(id,now,total=0) {
  return {id,since:now,plugs:0,ms:0,total};
}
export function restore(saved,id,now) {
  if (saved?.id===id && saved.since<=now &&
    [saved.since,saved.total,saved.plugs,saved.ms].every(x=>Number.isSafeInteger(x)&&x>=0))
    return saved;
  return fresh(id,now);
}
export function blocked(s,now) {
  return fresh(s.id,now,s.total+1);
}
// eACState: 0 unknown, 1 unplugged, 2 connected, 3 connected slow.
// Do not credit an initial sample, unknown states or long gaps (sleep/reload).
export function sample(s,prev,ac,now,mono) {
  const cur={ac,now,mono};
  if (!prev) return cur;
  const wall=now-prev.now, elapsed=mono-prev.mono;
  if (wall<0 || wall>25000 || elapsed<0 || Math.abs(elapsed-wall)>2000) return cur;
  if (ac===2 || ac===3) {
    if (prev.ac===1) s.plugs++;
    if (prev.ac===2 || prev.ac===3) s.ms+=Math.floor(Math.min(wall,elapsed));
  }
  return cur;
}
export function ready(s,now) {
  return now-s.since>=14*DAY && s.plugs>=15 && s.ms>=20*HOUR;
}
export function describe(s,now,t=en) {
  if (ready(s,now)) return t.ready;
  const count=s.total===0?t.zero:s.total===1?t.single:t.multiple.replace("{n}",String(s.total));
  return count+" "+t.progress.replace("{days}",String(Math.floor((now-s.since)/DAY)))
    .replace("{plugs}",String(s.plugs)).replace("{hours}",String(Math.floor(s.ms/HOUR)));
}
