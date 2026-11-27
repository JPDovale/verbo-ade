import { z } from 'zod';
import { runtimeSchema, slugSchema } from '../schemas/agent.schema';
import { projectPathSchema, projectSchema } from '../schemas/project.schema';
import { findingSchema } from '../schemas/settings.schema';
import { defineContract } from '../kernel/contract';

const byPath = z.strictObject({ path: projectPathSchema });
const runtimes = z.record(slugSchema, runtimeSchema);

/**
 * Os projetos: repositórios git com a pasta `.verbo` (os agentes e as salas do projeto, versionados
 * com ele), abertos nesta máquina. Os agentes e as salas de um projeto passam pelos módulos `agents`
 * e `rooms`, com o `project`; aqui fica como cada agente roda para a pessoa.
 */
export const projectsContract = defineContract('projects', {
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ projects: z.array(projectSchema), invalid: z.array(findingSchema) }),
  },
  /** Abre o repositório git que contém a pasta (sem `.verbo`, ela nasce com o `verbo.yaml`). */
  add: { input: byPath, output: projectSchema },
  /** Fecha o projeto nesta máquina: os arquivos dele ficam. */
  remove: { input: byPath, output: byPath },
  /** Quem é a pessoa no projeto e como cada agente roda para ela (os que ela trocou). */
  mine: {
    input: byPath,
    output: z.strictObject({ person: slugSchema.nullable(), runtimes }),
  },
  /** Como um agente do projeto roda para a pessoa, ou de volta ao padrão dele (`null`). */
  choose: {
    input: z.strictObject({
      path: projectPathSchema,
      agent: slugSchema,
      runtime: runtimeSchema.nullable(),
    }),
    output: z.strictObject({ runtimes }),
  },
});
