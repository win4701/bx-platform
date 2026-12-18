import { z } from 'zod';
export const transferSchema=z.object({to_user:z.string().min(1),asset:z.string().min(2).max(12),amount:z.string().regex(/^\\d+(\\.\\d{1,12})?$/)}); export const withdrawSchema=z.object({asset:z.string().min(2).max(12),amount:z.string().regex(/^\\d+(\\.\\d{1,12})?$/),address:z.string().min(10).max(512)});
