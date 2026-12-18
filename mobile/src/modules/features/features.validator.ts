import {featureFlagsSchema} from './features.schema';export const validateFeatureFlags=(v:unknown):boolean=>featureFlagsSchema.safeParse(v).success;
