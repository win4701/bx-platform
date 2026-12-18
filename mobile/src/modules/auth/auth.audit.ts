import { audit } from '@/core/audit/audit';
export const authAudit={event(name:string):void{audit.record('auth_'+name);}};
