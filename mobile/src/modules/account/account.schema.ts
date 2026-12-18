import { z } from 'zod'; export const deletionSchema=z.object({confirmation:z.literal('DELETE'),reason:z.string().max(500).optional()});
