/* BLOXIO CASINO — modular browser entry point. */
import { STATE, BUS } from "./casino-state.js";
import { initLobby } from "./casino-lobby.js";
import { initCategories } from "./casino-categories.js";
import { initSearch } from "./casino-search.js";
import { loadGames } from "./casino-game-loader.js";
import { initWallet } from "./casino-wallet.js";
import { initFeed } from "./casino-feed.js";
import { updateJackpots } from "./casino-jackpot.js";
import { updateTournaments } from "./casino-tournaments.js";
import { updateLeaderboard } from "./casino-leaderboard.js";
import { CasinoAPI } from "./casino-api.js";
import { renderFairness } from "./casino-fairness.js";

let started=false;
export async function startCasino(){
  if(started)return STATE;
  initLobby();initCategories();initSearch();initWallet();initFeed();
  await loadGames();
  try{
    const history=await CasinoAPI.history();
    const data=history?.data||history||{};
    if(data.jackpots)updateJackpots(data.jackpots);
    if(data.tournaments)updateTournaments(data.tournaments);
    if(data.leaderboard)updateLeaderboard(data.leaderboard);
    if(data.fairness)renderFairness(data.fairness);
  }catch(error){console.warn("[CASINO] History sync unavailable.",error);}
  STATE.ready=true;started=true;BUS.emit("casino:ready",STATE);return STATE;
}
export function stopCasino(){STATE.ready=false;started=false;BUS.emit("casino:stopped");}
if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",()=>startCasino(),{once:true});
else startCasino();
