import { audit } from '@/core/audit/audit';
export const walletAudit={event(name:string):void{audit.record('wallet_'+name);}};
