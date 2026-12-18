import { z } from 'zod';
export const orderSchema=z.object({side:z.enum(['buy','sell']),pair:z.string().min(3),price:z.number().positive(),amount:z.number().positive()}); export const marketOrderSchema=z.object({side:z.enum(['buy','sell']),pair:z.string().min(3),amount:z.number().positive()});
