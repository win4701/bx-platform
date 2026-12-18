import { audit } from '@/core/audit/audit';
export const paymentsAudit={event(name:string):void{audit.record('payments_'+name);}};
