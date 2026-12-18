import { audit } from '@/core/audit/audit';
export const notificationsAudit={event(name:string):void{audit.record('notifications_'+name);}};
