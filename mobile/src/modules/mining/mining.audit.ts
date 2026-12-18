import { audit } from '@/core/audit/audit'; export const miningAudit={blocked():void{audit.record('mining_feature_blocked');}};
