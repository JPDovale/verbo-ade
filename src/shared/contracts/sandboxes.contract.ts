import { z } from 'zod';
import { projectPathSchema } from '../schemas/project.schema';
import { sandboxSchema } from '../schemas/sandbox.schema';
import { defineContract } from '../kernel/contract';

const byId = z.strictObject({ id: sandboxSchema.shape.id });
const byProject = z.strictObject({ project: projectPathSchema });

/**
 * Os sandboxes: a aplicação de uma pasta (a raiz do projeto, a worktree de um agente) subindo como a
 * receita do projeto (`.verbo/sandbox.yaml`) manda, com portas e containers só dela. Vários rodam ao
 * mesmo tempo, sem um disputar a porta do outro; quem cria as pastas (as cópias de trabalho) são os
 * agentes, nas tarefas.
 */
export const sandboxesContract = defineContract('sandboxes', {
  /** Os sandboxes desta máquina (de todos os projetos), com o estado de cada um agora. */
  list: {
    input: z.strictObject({}),
    output: z.strictObject({ sandboxes: z.array(sandboxSchema) }),
  },
  /**
   * Sobe a aplicação na pasta dada (onde se trabalha agora: a raiz do projeto ou a worktree de um
   * agente), no sandbox dela: o que ela já tem, ou um novo, na branch em que ela está. Nada de cópia
   * nem de branch nova.
   */
  create: {
    input: z.strictObject({ folder: projectPathSchema }),
    output: sandboxSchema,
  },
  /** Sobe a aplicação do sandbox (prepara a cópia na primeira vez). */
  start: { input: byId, output: sandboxSchema },
  /** Para a aplicação: a cópia e as portas continuam dele. */
  stop: { input: byId, output: sandboxSchema },
  /**
   * Para e apaga o sandbox: os containers saem e as portas voltam a ficar livres. A pasta de quem
   * chamou fica; só a cópia de uma tarefa (ou uma cópia antiga, na pasta dos sandboxes) sai.
   */
  remove: { input: byId, output: byId },
  /** O que a aplicação escreveu (o fim, quando é muito); `colored`, com as cores do terminal. */
  log: {
    input: byId.extend({ colored: z.boolean().optional() }),
    output: z.strictObject({ text: z.string() }),
  },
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
