import { z } from 'zod';
import { revisionSchema, revisionsSchema, slugSchema } from '../schemas/agent.schema';
import { roomSchema } from '../schemas/room.schema';
import { projectPathSchema } from '../schemas/project.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

/** Sem `project`, a pasta de configuração; com ele (a raiz do projeto), a `.verbo` do projeto. */
const project = projectPathSchema.optional();
const bySlug = z.strictObject({ slug: slugSchema, project });
const slugOnly = z.strictObject({ slug: slugSchema });

/** As salas definidas em `~/.verbo-ade/rooms` (ou na `.verbo/rooms` de um projeto, só com os agentes dele): agentes, quem lidera e quem chama ou reporta a quem. */
export const roomsContract = defineContract('rooms', {
  list: {
    input: z.strictObject({ project }),
    output: z.strictObject({
      rooms: z.array(roomSchema),
      invalid: z.array(findingSchema),
      revisions: revisionsSchema,
    }),
  },
  save: {
    input: roomSchema.extend({ project, revision: revisionSchema.optional() }),
    output: roomSchema,
  },
  remove: { input: bySlug, output: slugOnly },
});
