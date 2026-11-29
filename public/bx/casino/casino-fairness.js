import { CasinoAPI } from "./casino-api.js";
import { BUS } from "./casino-state.js";
export async function verifyRound(payload){
  if(!payload||typeof payload!=="object")throw new TypeError("Round verification payload is required.");
  const result=await CasinoAPI.verify(payload);BUS.emit("fairness:verified",result);return result;
}
export function renderFairness(data={}){
  const fields={serverSeed:"serverSeed",clientSeed:"clientSeed",nonce:"nonceSeed",hash:"hashSeed"};
  for(const [key,id] of Object.entries(fields)){const el=document.getElementById(id);if(el&&data[key]!==undefined)el.textContent=String(data[key]);}
}
