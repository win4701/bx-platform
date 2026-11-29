/* Casino catalogue copied from the supplied games.js; DOGE added as a UI currency only. */
import { STATE, SUPPORTED_CURRENCIES, BUS } from "./casino-state.js";
export const CASINO_GAMES = Object.freeze([
{id:"crash",name:"Crash",provider:"Bloxio Originals",image:"/assets/images/casino/crash.webp",category:"original",status:"active"},
{id:"dice",name:"Dice",provider:"Bloxio Originals",image:"/assets/images/casino/dice.webp",category:"original",status:"active"},
{id:"limbo",name:"Limbo",provider:"Bloxio Originals",image:"/assets/images/casino/limbo.webp",category:"original",status:"catalog"},
{id:"mines",name:"Mines",provider:"Bloxio Originals",image:"/assets/images/casino/mines.webp",category:"original",status:"catalog"},
{id:"hilo",name:"HiLo",provider:"Bloxio Originals",image:"/assets/images/casino/hilo.webp",category:"original",status:"catalog"},
{id:"coinflip",name:"Coin Flip",provider:"Bloxio Originals",image:"/assets/images/casino/coinflip.webp",category:"original",status:"active"},
{id:"plinko",name:"Plinko",provider:"Bloxio Originals",image:"/assets/images/casino/plinko.webp",category:"original",status:"catalog"},
{id:"wheel",name:"Wheel",provider:"Bloxio Originals",image:"/assets/images/casino/wheel.webp",category:"original",status:"catalog"},
{id:"keno",name:"Keno",provider:"Bloxio Originals",image:"/assets/images/casino/keno.webp",category:"original",status:"catalog"},
{id:"blackjack",name:"Blackjack",provider:"Bloxio Originals",image:"/assets/images/casino/blackjack.webp",category:"card",status:"catalog"},
{id:"baccarat",name:"Baccarat",provider:"Bloxio Originals",image:"/assets/images/casino/baccarat.webp",category:"card",status:"catalog"},
{id:"roulette",name:"Roulette",provider:"Bloxio Originals",image:"/assets/images/casino/roulette.webp",category:"roulette",status:"catalog"},
{id:"airboss",name:"Air Boss",provider:"Bloxio Arcade",image:"/assets/images/casino/airboss.webp",category:"arcade",status:"catalog"},
{id:"birds-party",name:"Birds Party",provider:"Bloxio Arcade",image:"/assets/images/casino/birdsparty.webp",category:"arcade",status:"catalog"},
{id:"tower-rush",name:"Tower Rush",provider:"Bloxio Arcade",image:"/assets/images/casino/tower.webp",category:"arcade",status:"catalog"},
{id:"chicken-road",name:"Chicken Road",provider:"Bloxio Arcade",image:"/assets/images/casino/chicken.webp",category:"arcade",status:"catalog"},
{id:"bananafarm",name:"Banana Farm",provider:"Bloxio Slots",image:"/assets/images/casino/bananafarm.webp",category:"slot",status:"catalog"},
{id:"fruitparty",name:"Fruit Party",provider:"Bloxio Slots",image:"/assets/images/casino/fruitparty.webp",category:"slot",status:"catalog"}
]);
export function initLobby(){
  STATE.games=[...CASINO_GAMES]; STATE.featured=STATE.games.filter(g=>["crash","mines","plinko","dice"].includes(g.id));
  renderLobby(); BUS.emit("lobby:ready",STATE.games); return STATE.games;
}
export function filteredGames(){
  const term=STATE.search.trim().toLowerCase();
  return STATE.games.filter(g=>(STATE.category==="all"||g.category===STATE.category)&&(!term||`${g.name} ${g.category} ${g.provider}`.toLowerCase().includes(term)));
}
export function renderLobby(){
  if (typeof document === "undefined") return;
  const grid=document.querySelector("#casinoGamesGrid");
  const featured=document.querySelector("#casinoFeaturedTrack");
  const card=g=>`<article class="casino-game-card" data-game-card="${g.id}"><img src="${g.image}" alt="" loading="lazy" onerror="this.hidden=true"><div class="game-info"><strong>${esc(g.name)}</strong><small>${esc(g.provider)} · ${g.status==="active"?"Available":"Catalog"}</small></div></article>`;
  if(grid) grid.innerHTML=filteredGames().map(card).join("");
  if(featured) featured.innerHTML=STATE.featured.map(card).join("");
  const count=document.querySelector("#casinoGamesCount"); if(count) count.textContent=String(STATE.games.length);
  const counters={original:"catOriginals",arcade:"catArcade",card:"catCards",slot:"catSlots",roulette:"catRoulette"};
  for(const [category,id] of Object.entries(counters)){const el=document.getElementById(id);if(el)el.textContent=String(STATE.games.filter(g=>g.category===category).length);}
}
function esc(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
export { SUPPORTED_CURRENCIES };
