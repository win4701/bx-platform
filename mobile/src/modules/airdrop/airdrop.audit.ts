import { audit } from '@/core/audit/audit'; export const airdropAudit={blocked():void{audit.record('airdrop_feature_blocked');}};
