import { z } from 'zod';
import { agentSchema, slugSchema } from '../schemas/agent.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

const bySlug = z.strictObject({ slug: slugSchema });

/** Os agentes definidos em `~/.verbo-ade/agents`. */
export const agentsContract = defineContract('agents', {
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ agents: z.array(agentSchema), invalid: z.array(findingSchema) }),
  },
  get: { input: bySlug, output: agentSchema },
  save: { input: agentSchema, output: agentSchema },
  remove: { input: bySlug, output: bySlug },
});
