import { z } from 'zod';
import type { AppTool, Chat, Worktree } from '../../../../shared/schemas/chat.schema';
import { registeredEffortOf } from '../../../../shared/schemas/harness.schema';
import type { RuntimeService } from '../../connections/services/runtime.service';
import type { RunsRepository } from '../../metrics/repositories/runs.repository';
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
 * anotada como deste chat, para o agente iterar com a pessoa sem mexer na pasta do projeto. Daí em
 * diante a conversa conta como uma tarefa de iteração nas métricas (a execução começa já), e quem ela delegar
 * trabalha nessa mesma cópia. Uma conversa tem uma só: pedir de novo devolve a mesma.
 */
export class IterateService {
  constructor(
    private readonly assign: AssignService,
    private readonly own: OwnService,
    private readonly runs: RunsRepository,
    private readonly runtimes: RuntimeService,
  ) {}

  execute(chat: Chat): AppTool[] {
    const { project } = chat;
    const helper = chat.parent !== undefined || chat.subagent !== undefined;
    if (project === undefined || helper || chat.worktree !== undefined) return [];
    return [
      {
        name: 'create_worktree',
        description:
          'Cria uma worktree nova do projeto (uma branch nova verbo/<nome>, saída da branch base) para você iterar nesta conversa sem mexer na pasta do projeto, que outras sessões dividem. Use esta ferramenta em vez de `git worktree add`: é ela que faz a conversa contar como uma tarefa de iteração e mostra a worktree na seção lateral da pessoa. Devolve o caminho; se a conversa já tem uma, devolve a mesma.',
        input,
        start: async (given) => {
          const known = this.own.execute(chat.id);
          if (!known.ok) return known.error.message;
          if (known.value !== null) return told(known.value, false);
          const parsed = input.safeParse(given);
          if (!parsed.success)
            return 'Dê em `name` o que a iteração entrega, em poucas palavras (ao menos 3 letras).';
          const created = await this.assign.execute(
            project,
            parsed.data.name,
            'synchronized',
            chat.id,
          );
          if (!created.ok) return `A worktree não foi criada: ${created.error.message}`;
          this.runs.iterate(chat, registeredEffortOf(this.runtimes.descriptors, chat.runtime));
          return told(created.value, true);
        },
      },
    ];
  }
}
