import type {FeatureFlags} from './features.types';export const featuresService={isEnabled:(flags:FeatureFlags,key:keyof FeatureFlags):boolean=>flags[key]};
