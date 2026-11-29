import { STATE, BUS } from "./casino-state.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function updateTournaments(items=[]){
  STATE.tournaments=Array.isArray(items)?items:[];
  const el=document.getElementById("casinoTournamentList");
  if(el)el.innerHTML=STATE.tournaments.map(t=>`<article><strong>${esc(t.name||t.title||"Tournament")}</strong><span>${esc(t.prize||t.prizePool||"")}</span></article>`).join("");
  const players=document.getElementById("tournamentPlayers");if(players)players.textContent=`${STATE.tournaments.reduce((n,t)=>n+Number(t.players||0),0)} Players`;
  BUS.emit("tournaments:update",STATE.tournaments);return STATE.tournaments;
}
