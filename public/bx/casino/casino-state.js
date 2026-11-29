/* BLOXIO CASINO — shared client state; server remains authoritative. */
export const SUPPORTED_CURRENCIES = Object.freeze(["BX","XBC","STR","EUBX","SHIB","PEPE","BONK","DOGE"]);
export const STATE = {
  ready:false, currency:"BX", activeGame:null,
  wallet:Object.fromEntries(SUPPORTED_CURRENCIES.map(code=>[code,0])),
  games:[], featured:[], category:"all", search:"",
  feeds:{live:[],winners:[],bigWins:[]},
  jackpots:{}, tournaments:[], leaderboard:[],
  limits:{quote:"EUR", source:"backend", byCurrency:{}},
  runtime:{api:false,socket:false}
};
export const BUS = (() => {
  const events = new Map();
  return Object.freeze({
    on(name,fn){ if(typeof fn!=="function") return ()=>{}; if(!events.has(name)) events.set(name,new Set()); events.get(name).add(fn); return ()=>events.get(name)?.delete(fn); },
    emit(name,payload){ for(const fn of events.get(name)||[]) { try{fn(payload);}catch(error){console.error("[casino event]",name,error);} } }
  });
})();
export function setCurrency(code){
  if(!SUPPORTED_CURRENCIES.includes(code)) return false;
  STATE.currency=code; BUS.emit("currency:change",code); return true;
}
export function setBalances(balances={}){
  for(const code of SUPPORTED_CURRENCIES){
    const raw=balances?.[code];
    if(raw!==undefined){ const n=Number(typeof raw==="object"?raw.available:raw); if(Number.isFinite(n)&&n>=0) STATE.wallet[code]=n; }
  }
  BUS.emit("wallet:update",STATE.wallet); return STATE.wallet;
}
