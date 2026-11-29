import { STATE, BUS } from "./casino-state.js";
import { renderLobby } from "./casino-lobby.js";
export function setSearch(value=""){STATE.search=String(value);renderLobby();BUS.emit("search:change",STATE.search);return STATE.search;}
export function initSearch(){
  const input=document.querySelector("#casinoSearch"); if(!input||input.dataset.searchBound)return;
  input.dataset.searchBound="1"; input.addEventListener("input",()=>setSearch(input.value));
}
