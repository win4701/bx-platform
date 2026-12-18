import { audit } from '@/core/audit/audit'; export const accountAudit={deletionRequested():void{audit.record('account_deletion_requested');}};
