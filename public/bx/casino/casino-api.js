/* Existing casino HTTP contract retained from casino-main.js. */
const ROUTES = Object.freeze({
  games:"/api/casino/games", play:"/api/casino/play", history:"/api/casino/history",
  verify:"/api/casino/verify", crashJoin:"/api/casino/crash/join", crashCashout:"/api/casino/crash/cashout"
});
function idempotencyKey(){
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}
export async function request(path, options={}){
  const token=globalThis.localStorage?.getItem("token");
  const headers={Accept:"application/json",...(options.body?{"Content-Type":"application/json"}:{}),...(token?{Authorization:`Bearer ${token}`} :{}),...options.headers};
  const response=await fetch(path,{...options,headers,credentials:"same-origin"});
  const type=response.headers.get("content-type")||"";
  const data=type.includes("application/json")?await response.json():await response.text();
  if(!response.ok){const error=new Error(data?.message||data?.error||`HTTP ${response.status}`);error.status=response.status;error.data=data;throw error;}
  return data;
}
export const CasinoAPI=Object.freeze({
  routes:ROUTES,
  games:()=>request(ROUTES.games),
  history:()=>request(ROUTES.history),
  play:(payload)=>request(ROUTES.play,{method:"POST",headers:{"X-Idempotency-Key":idempotencyKey()},body:JSON.stringify(payload)}),
  verify:(payload)=>request(ROUTES.verify,{method:"POST",body:JSON.stringify(payload)}),
  crashJoin:(payload)=>request(ROUTES.crashJoin,{method:"POST",body:JSON.stringify(payload)}),
  crashCashout:(payload)=>request(ROUTES.crashCashout,{method:"POST",body:JSON.stringify(payload)})
});
