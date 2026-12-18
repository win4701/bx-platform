import { audit } from '@/core/audit/audit';
export const marketAudit={event(name:string):void{audit.record('market_'+name);}};
