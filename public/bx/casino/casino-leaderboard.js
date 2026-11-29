import { STATE, BUS } from "./casino-state.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
export function updateLeaderboard(rows=[]){
  STATE.leaderboard=Array.isArray(rows)?rows:[];
  const html=STATE.leaderboard.slice(0,100).map((p,i)=>`<div class="casino-leader-row"><span>${i+1}. ${esc(p.username||p.name||"Player")}</span><strong>${esc(p.wagered??p.score??"—")}</strong></div>`).join("");
  const list=document.getElementById("casinoLeaderboard");if(list)list.innerHTML=html;
  const top=document.getElementById("casinoLeaderboardTop3");if(top)top.innerHTML=STATE.leaderboard.slice(0,3).map((p,i)=>`<div>${i+1}. ${esc(p.username||p.name||"Player")}</div>`).join("");
  BUS.emit("leaderboard:update",STATE.leaderboard);return STATE.leaderboard;
}
