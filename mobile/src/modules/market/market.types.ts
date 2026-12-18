export interface OrderInput { side:'buy'|'sell'; pair:string; price:number; amount:number } export interface MarketOrderInput { side:'buy'|'sell'; pair:string; amount:number }
