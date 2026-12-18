export interface ApiEnvelope<T>{success?:boolean;ok?:boolean;error?:string;data?:T;[key:string]:unknown}
export interface RequestOptions{method?:'GET'|'POST'|'PUT'|'PATCH'|'DELETE';body?:unknown;authenticated?:boolean;idempotency?:boolean;signal?:AbortSignal}
export class ApiError extends Error{constructor(message:string,public readonly status:number,public readonly code?:string){super(message);this.name='ApiError';}}
