import { STATE, SUPPORTED_CURRENCIES, BUS, setCurrency, setBalances } from "./casino-state.js";
function fmt(value){return Number(value||0).toLocaleString(undefined,{maximumFractionDigits:8});}
export function renderWallet(){
  const map={BX:"casinoBXBalance",XBC:"casinoXBCBalance",STR:"casinoSTRBalance",EUBX:"casinoEUBXBalance"};
  for(const [code,id] of Object.entries(map)){const el=document.getElementById(id);if(el)el.textContent=fmt(STATE.wallet[code]);}
  const top=document.getElementById("casinoWalletText");if(top)top.textContent=`${fmt(STATE.wallet[STATE.currency])} ${STATE.currency}`;
  document.querySelectorAll(".casino-currency").forEach(btn=>{
    const active=btn.dataset.currency===STATE.currency;btn.classList.toggle("active",active);btn.setAttribute("aria-pressed",String(active));
  });
}
export function chooseCurrency(code){if(!SUPPORTED_CURRENCIES.includes(code))return false;setCurrency(code);renderWallet();return true;}
export function initWallet(){
  document.querySelectorAll(".casino-currency").forEach(btn=>{
    if(btn.dataset.walletBound)return;btn.dataset.walletBound="1";
    btn.addEventListener("click",()=>chooseCurrency(btn.dataset.currency));
  });
  BUS.on("wallet:update",renderWallet);BUS.on("currency:change",renderWallet);renderWallet();
}
export { setBalances };
