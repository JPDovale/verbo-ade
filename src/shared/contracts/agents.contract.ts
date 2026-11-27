import { z } from 'zod';
import { agentSchema, slugSchema } from '../schemas/agent.schema';
import { projectPathSchema } from '../schemas/project.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

/** Sem `project`, a pasta de configuração; com ele (a raiz do projeto), a `.verbo` do projeto. */
const project = projectPathSchema.optional();
const bySlug = z.strictObject({ slug: slugSchema, project });
const slugOnly = z.strictObject({ slug: slugSchema });

/** Os agentes definidos em `~/.verbo-ade/agents` ou na `.verbo/agents` de um projeto. */
export const agentsContract = defineContract('agents', {
  list: {
    input: z.strictObject({ project }),
    output: z.strictObject({ agents: z.array(agentSchema), invalid: z.array(findingSchema) }),
  },
  get: { input: bySlug, output: agentSchema },
  save: { input: agentSchema.extend({ project }), output: agentSchema },
  remove: { input: bySlug, output: slugOnly },
});
