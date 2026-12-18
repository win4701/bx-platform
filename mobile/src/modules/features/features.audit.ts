import {audit} from '@/core/audit/audit';export const featuresAudit={loaded():void{audit.record('feature_flags_loaded');}};
