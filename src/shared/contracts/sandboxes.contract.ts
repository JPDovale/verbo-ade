import { z } from 'zod';
import { branchSchema, projectPathSchema } from '../schemas/project.schema';
import { sandboxSchema } from '../schemas/sandbox.schema';
import { defineContract } from '../kernel/contract';

const byId = z.strictObject({ id: sandboxSchema.shape.id });
const byProject = z.strictObject({ project: projectPathSchema });

/**
 * Os sandboxes: cópias limpas de um projeto (uma worktree do git, a partir de qualquer branch), cada
 * uma numa pasta e com portas só dela, onde a aplicação sobe como a receita do projeto
 * (`.verbo/sandbox.yaml`) manda. Vários rodam ao mesmo tempo, sem um disputar a porta do outro.
 */
export const sandboxesContract = defineContract('sandboxes', {
  /** Os sandboxes desta máquina (de todos os projetos), com o estado de cada um agora. */
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ sandboxes: z.array(sandboxSchema) }),
  },
  /**
   * Cria um sandbox do projeto a partir de `from` e já o sobe. `branch` é a branch nova dele (igual a
   * `from`, a própria `from`; `null`, o HEAD solto em `from`).
   */
  create: {
    input: z.strictObject({
      project: projectPathSchema,
      name: z.string().trim().min(1, 'Dê um nome ao sandbox.').max(60),
      from: branchSchema,
      branch: branchSchema.nullable(),
    }),
    output: sandboxSchema,
  },
  /** Sobe a aplicação do sandbox (prepara a cópia na primeira vez). */
  start: { input: byId, output: sandboxSchema },
  /** Para a aplicação: a cópia e as portas continuam dele. */
  stop: { input: byId, output: sandboxSchema },
  /** Para e apaga o sandbox: a worktree sai (a branch fica) e as portas voltam a ficar livres. */
  remove: { input: byId, output: byId },
  /** O que a aplicação escreveu (o fim, quando é muito). */
  log: { input: byId, output: z.strictObject({ text: z.string() }) },
  /**
   * A receita do projeto (o texto do `.verbo/sandbox.yaml`; `null` sem ele) e uma sugestão, mapeada
   * do que o repositório mostra (o `package.json`, os `.env` de exemplo).
   */
  recipe: {
    input: byProject,
    output: z.strictObject({ text: z.string().nullable(), suggested: z.string() }),
  },
  /** Grava a receita do projeto (só se ela for válida). */
  save: {
    input: z.strictObject({ project: projectPathSchema, text: z.string().min(1) }),
    output: z.strictObject({ text: z.string() }),
  },
});
