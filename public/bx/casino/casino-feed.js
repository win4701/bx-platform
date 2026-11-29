import { STATE, BUS } from "./casino-state.js";
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function renderList(id,items,mapper){const el=document.getElementById(id);if(el)el.innerHTML=(items||[]).slice(0,30).map(mapper).join("");}
export function updateFeed(payload={}){
  if(Array.isArray(payload.live))STATE.feeds.live=payload.live;
  if(Array.isArray(payload.winners))STATE.feeds.winners=payload.winners;
  if(Array.isArray(payload.bigWins))STATE.feeds.bigWins=payload.bigWins;
  renderList("casinoTickerTrack",STATE.feeds.live,x=>`<span>${esc(x.text||x.game||"Live activity")}</span>`);
  renderList("casinoLiveWinners",STATE.feeds.winners,x=>`<div>${esc(x.username||"Player")} · ${esc(x.amount??x.profit??"—")} ${esc(x.currency||"")}</div>`);
  renderList("bigWinsTrack",STATE.feeds.bigWins,x=>`<div>${esc(x.username||"Player")} · ${esc(x.game||"Game")} · ${esc(x.amount??x.profit??"—")} ${esc(x.currency||"")}</div>`);
  BUS.emit("feed:update",STATE.feeds);
}
export function initFeed(){updateFeed();}
