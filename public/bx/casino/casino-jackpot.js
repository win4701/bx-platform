import { STATE, BUS } from "./casino-state.js";
export function updateJackpots(data={}){
  STATE.jackpots={...STATE.jackpots,...data};
  const ids={crash:"jackpotCrash",mines:"jackpotMines",plinko:"jackpotPlinko",wheel:"jackpotWheel"};
  for(const [key,id] of Object.entries(ids)){const el=document.getElementById(id);if(el&&STATE.jackpots[key]!==undefined)el.textContent=String(STATE.jackpots[key]);}
  BUS.emit("jackpot:update",STATE.jackpots);return STATE.jackpots;
}
