import { deletionSchema } from './account.schema'; export const accountValidator={deletion:(value:unknown)=>deletionSchema.safeParse(value).success};
