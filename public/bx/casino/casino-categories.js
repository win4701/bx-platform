import { STATE, BUS } from "./casino-state.js";
import { renderLobby } from "./casino-lobby.js";
const ALIASES={originals:"original",slots:"slot",cards:"card"};
export function setCategory(value="all"){
  const category=ALIASES[value]||value;
  STATE.category=category;
  document.querySelectorAll(".casino-filter-btn").forEach(button=>{
    const active=(ALIASES[button.dataset.tab]||button.dataset.tab)===category;
    button.classList.toggle("active",active); button.setAttribute("aria-pressed",String(active));
  });
  renderLobby(); BUS.emit("category:change",category); return category;
}
export function initCategories(){
  document.querySelectorAll(".casino-filter-btn").forEach(button=>{
    if(button.dataset.categoryBound) return; button.dataset.categoryBound="1";
    button.addEventListener("click",()=>setCategory(button.dataset.tab||"all"));
  });
}
