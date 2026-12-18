import { z } from 'zod';
export const depositSchema=z.object({amount:z.number().positive(),asset:z.string().min(2)}); export const withdrawSchema=z.object({amount:z.number().positive(),asset:z.string().min(2),address:z.string().min(10).max(512)});
