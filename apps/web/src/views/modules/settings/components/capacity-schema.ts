import {z} from 'zod';

export const capacitySchema = z.number().int().min(1).max(2_147_483_647);
