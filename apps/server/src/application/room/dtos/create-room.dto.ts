import {z} from 'zod';
import {createZodDto} from '@application/@shared/validation/dto';

export const roomCapacitySchema = z.number().int().min(1).max(2_147_483_647);

export const createRoomSchema = z.object({
    name: z.string().min(1).max(255),
    capacity: roomCapacitySchema.optional(),
});

export class CreateRoomDto extends createZodDto(createRoomSchema) {}
