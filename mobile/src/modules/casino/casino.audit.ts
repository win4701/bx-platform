import { audit } from '@/core/audit/audit'; export const casinoAudit={blocked():void{audit.record('casino_feature_blocked');}};
