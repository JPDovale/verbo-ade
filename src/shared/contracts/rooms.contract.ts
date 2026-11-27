import { z } from 'zod';
import { slugSchema } from '../schemas/agent.schema';
import { roomSchema } from '../schemas/room.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

const bySlug = z.strictObject({ slug: slugSchema });

/** As salas definidas em `~/.verbo-ade/rooms`: agentes, quem lidera e quem chama ou reporta a quem. */
export const roomsContract = defineContract('rooms', {
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ rooms: z.array(roomSchema), invalid: z.array(findingSchema) }),
  },
  save: { input: roomSchema, output: roomSchema },
  remove: { input: bySlug, output: bySlug },
});
