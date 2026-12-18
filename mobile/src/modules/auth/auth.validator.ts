import { authSchema } from './auth.schema';
export const authValidator={validate(value:unknown):boolean{return authSchema.safeParse(value).success;}};
