const key="ShowConnectedSlowDetails";
// Remember the exact Steam handler, even after undoing a conflicting hook.
const handlers=new WeakMap();
export function compatible(store) {
  try {
    const proto=store && Object.getPrototypeOf(store);
    if(handlers.has(store) && handlers.get(store)!==store.OnBatteryStateChanged) return false;
    return typeof proto?.[key]==="function" && typeof store.OnBatteryStateChanged==="function" &&
      typeof proto.OnBatteryStateChanged==="function" &&
      /\.ShowConnectedSlowDetails\s*\(/.test(String(proto.OnBatteryStateChanged)) &&
      !Object.hasOwn(store,key) && Object.isExtensible(store);
  } catch { return false; }
}
export function suppress(store, count=()=>{}) {
  if (!compatible(store)) return null;
  const proto=Object.getPrototypeOf(store), original=proto[key], handler=proto.OnBatteryStateChanged;
  const bound=store.OnBatteryStateChanged;
  function legionPowerMuted() {
    // Includes manual attempts to open the same dialog: conservative for advice.
    try { count(); } catch { /* never interrupt Steam battery processing */ }
  }
  try {
    Object.defineProperty(store,key,{configurable:true,writable:true,value:legionPowerMuted});
  } catch { return null; }
  handlers.set(store,bound);
  const undo=()=>{if(store[key]===legionPowerMuted) delete store[key]};
  undo.valid=()=>store[key]===legionPowerMuted && Object.getPrototypeOf(store)===proto &&
    proto[key]===original && proto.OnBatteryStateChanged===handler && store.OnBatteryStateChanged===bound;
  return undo;
}
