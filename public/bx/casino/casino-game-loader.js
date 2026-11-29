import { STATE, BUS } from "./casino-state.js";
import { CasinoAPI } from "./casino-api.js";
import { CASINO_GAMES, renderLobby } from "./casino-lobby.js";
export async function loadGames(){
  STATE.games=[...CASINO_GAMES];
  try{
    const result=await CasinoAPI.games();
    const remote=Array.isArray(result)?result:(result?.games||result?.data?.games);
    if(Array.isArray(remote)){
      const byId=new Map(remote.map(g=>[g.id,g]));
      STATE.games=STATE.games.map(game=>byId.has(game.id)?{...game,...byId.get(game.id)}:game);
      STATE.runtime.api=true;
    }
  }catch(error){console.warn("[CASINO] Games API unavailable; showing local catalogue.",error);}
  STATE.featured=STATE.games.filter(g=>g.featured||["crash","mines","plinko","dice"].includes(g.id));
  renderLobby(); BUS.emit("games:loaded",STATE.games); return STATE.games;
}
