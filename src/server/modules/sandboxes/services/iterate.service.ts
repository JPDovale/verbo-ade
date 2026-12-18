import { z } from 'zod';
import type { AppTool, Chat, Worktree } from '../../../../shared/schemas/chat.schema';
import type { AssignService } from './assign.service';
import type { OwnService } from './own.service';

const input = z.object({
  name: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .describe(
      'O que a iteração entrega, em poucas palavras (ex.: "filtro de datas no relatório"): vira a branch verbo/<nome>.',
    ),
});

/** O que o agente ouve depois de criar (ou reencontrar) a worktree. */
function told(worktree: Worktree, fresh: boolean): string {
  const how = fresh ? 'Worktree criada' : 'Esta conversa já tem uma worktree';
  return [
    `${how}: ${worktree.path} (branch ${worktree.branch}, saída de ${worktree.from}).`,
    'Trabalhe nela pelos caminhos absolutos (a pasta desta conversa continua a do projeto). Para subir a aplicação dela, use sandbox_start com `path` igual a essa pasta.',
  ].join('\n');
}

/**
 * A ferramenta `create_worktree` do chat da pessoa num projeto, fora de uma worktree: cria uma cópia
 * de trabalho nova (uma worktree numa branch nova, saída da base, como a de uma tarefa delegada),
 * anotada como deste chat, para o agente iterar com a pessoa sem mexer na pasta do projeto. As
 * tarefas que a conversa delegar ganham, cada uma, a própria cópia. Uma conversa tem uma só: pedir de
 * novo devolve a mesma.
 */
export class IterateService {
  constructor(
    private readonly assign: AssignService,
    private readonly own: OwnService,
  ) {}

  execute(chat: Chat): AppTool[] {
    const { project } = chat;
    const helper = chat.parent !== undefined || chat.subagent !== undefined;
    if (project === undefined || helper || chat.worktree !== undefined) return [];
    return [
      {
        name: 'create_worktree',
        description:
          'Cria uma worktree nova do projeto (uma branch nova verbo/<nome>, saída da branch base) para você iterar nesta conversa sem mexer na pasta do projeto, que outras sessões dividem. Use esta ferramenta em vez de `git worktree add`: é ela que mostra a worktree na seção lateral da pessoa. Devolve o caminho; se a conversa já tem uma, devolve a mesma.',
        input,
        start: async (given) => {
          const known = this.own.execute(chat.id);
          if (!known.ok) return known.error.message;
          if (known.value !== null) return told(known.value, false);
          const parsed = input.safeParse(given);
          if (!parsed.success)
            return 'Dê em `name` o que a iteração entrega, em poucas palavras (ao menos 3 letras).';
          const created = await this.assign.execute(project, parsed.data.name, 'synchronized', {
            chat: chat.id,
          });
          if (!created.ok) return `A worktree não foi criada: ${created.error.message}`;
          return told(created.value, true);
        },
      },
    ];
  }
}
