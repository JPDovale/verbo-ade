import { z } from 'zod';
import {
  agentSchema,
  revisionSchema,
  revisionsSchema,
  scriptFileSchema,
  slugSchema,
} from '../schemas/agent.schema';
import { projectPathSchema } from '../schemas/project.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

/** Sem `project`, a pasta de configuração; com ele (a raiz do projeto), a `.verbo` do projeto. */
const project = projectPathSchema.optional();
const bySlug = z.strictObject({ slug: slugSchema, project });
const slugOnly = z.strictObject({ slug: slugSchema });

/** Os scripts dos evals de um agente: o nome de cada arquivo da pasta `evals/` e o texto dele. */
const scriptsSchema = z.record(scriptFileSchema, z.string());

/** Os agentes definidos em `~/.verbo-ade/agents` ou na `.verbo/agents` de um projeto. */
export const agentsContract = defineContract('agents', {
  list: {
    input: z.strictObject({ project }),
    output: z.strictObject({
      agents: z.array(agentSchema),
      invalid: z.array(findingSchema),
      revisions: revisionsSchema,
    }),
  },
  get: { input: bySlug, output: agentSchema },
  /**
   * Cria ou atualiza um agente; com `scripts`, a pasta `evals/` dele passa a ter exatamente esses
   * arquivos. Um eval que aponta para um script que não existe é recusado.
   */
  save: {
    input: agentSchema.extend({
      project,
      scripts: scriptsSchema.optional(),
      revision: revisionSchema.optional(),
    }),
    output: agentSchema,
  },
  /** Os scripts dos evals de um agente (a pasta `evals/` dele). */
  scripts: { input: bySlug, output: z.strictObject({ scripts: scriptsSchema }) },
  remove: { input: bySlug, output: slugOnly },
});
