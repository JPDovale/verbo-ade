import { z } from 'zod';
import type { Answer, AppTool, Chat } from '../../../../shared/schemas/chat.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { TurnsRepository } from '../../chats/repositories/turns.repository';
import type { GrantsRepository } from '../repositories/grants.repository';
import type { ScopeService } from './scope.service';

/** A entrada da `request_approval`. */
const requestInput = z.object({
  items: z
    .array(z.string().trim().min(1).max(1000))
    .min(1)
    .describe(
      'Os itens a aprovar, cada um exatamente como o eval o escreve (na política de diff: `<caminho> [<regra>] <mensagem>`, sem o número da linha).',
    ),
  branch: z
    .string()
    .min(1)
    .optional()
    .describe(
      'A branch do projeto em que os itens valem; sem ela, a da cópia de trabalho desta conversa.',
    ),
  reason: z
    .string()
    .min(1)
    .optional()
    .describe('Por que a mudança é necessária, em uma ou duas frases, para a pessoa decidir.'),
});

type Request = z.infer<typeof requestInput>;

/** O que a pessoa aprovou, entre os itens pedidos (o que veio a mais é ignorado). */
function approvedOf(items: readonly string[], answer: Answer): string[] {
  return answer.kind === 'approval' ? items.filter((item) => answer.approved.includes(item)) : [];
}

/** Itens numa lista de linhas. */
function bullets(items: readonly string[]): string {
  return items.map((item) => `- ${item}`).join('\n');
}

/** O que contar ao modelo depois da resposta: o que foi aprovado, por quem, e o que ficou de fora. */
function report(
  branch: string,
  by: string,
  approved: readonly string[],
  left: readonly string[],
): string {
  const denied =
    left.length === 0
      ? []
      : [`Sem aprovação (continuam reprovando; não contorne):\n${bullets(left)}`];
  if (approved.length === 0)
    return [`${by} não aprovou nenhum item na branch ${branch}.`, ...denied].join('\n\n');
  return [
    `${by} aprovou, na branch ${branch}:\n${bullets(approved)}`,
    'A aprovação está registrada: os evals da branch recebem esses itens como aprovados, e os agentes que trabalham nela os veem como autorização da pessoa. Ela vale só para esses itens; um item novo precisa de outro pedido.',
    ...denied,
  ].join('\n\n');
}

/**
 * A ferramenta de aprovação de um chat da pessoa num projeto: `request_approval` mostra à pessoa os
 * itens que um eval apontou numa branch, no lugar da caixa de mensagem, e espera. Só o que ela marcar
 * e confirmar na interface fica aprovado (no estado privado, com quem, quando e em qual chat): o
 * agente pede, mas não tem como se aprovar. Subagentes e tarefas delegadas não pedem: ninguém está
 * olhando esses chats, e quem fala com a pessoa é quem delegou.
 */
export class ApprovalToolsService {
  constructor(
    private readonly turns: TurnsRepository,
    private readonly scope: ScopeService,
    private readonly clock: ClockProvider,
    private readonly grants: GrantsRepository,
  ) {}

  execute(chat: Chat): AppTool[] {
    const { project } = chat;
    if (project === undefined || chat.parent !== undefined || chat.subagent !== undefined)
      return [];
    return [
      {
        name: 'request_approval',
        description:
          'Pede à pessoa a aprovação de itens que um eval aponta como decisão de uma pessoa (na política de diff, os de "Precisa de uma pessoa") numa branch deste projeto, e espera a resposta dela. A pessoa vê os itens e marca os que aprova; só ela aprova. O que ela aprovar fica registrado para aquela branch: os evals passam a receber esses itens como aprovados, e os agentes que trabalham na branch os veem como autorização formal. Itens que aparecerem depois precisam de outro pedido. Devolve o que foi aprovado e o que não foi.',
        input: requestInput,
        start: async (input) => {
          const parsed = requestInput.safeParse(input);
          if (!parsed.success) return 'Diga os itens a aprovar, como o eval os escreve.';
          return await this.request(chat, project, parsed.data);
        },
      },
    ];
  }

  private async request(chat: Chat, folder: string, request: Request): Promise<string> {
    const branch = request.branch ?? chat.worktree?.branch;
    if (branch === undefined)
      return 'Esta conversa não tem uma cópia de trabalho: diga a branch (branch) em que os itens valem.';
    const scope = await this.scope.execute(folder, branch);
    if (!scope.ok) return scope.error.message;
    const { project, by } = scope.value;
    const items = [...new Set(request.items.map((item) => item.trim()))];
    const reason = request.reason === undefined ? {} : { reason: request.reason };
    const answer = await this.turns.ask(chat.id, { kind: 'approval', branch, items, ...reason });
    const approved = approvedOf(items, answer);
    const left = items.filter((item) => !approved.includes(item));
    if (approved.length === 0) return report(branch, by, approved, left);
    const at = this.clock.now();
    if (!at.ok) return at.error.message;
    const saved = this.grants.add(project, branch, {
      by,
      at: at.value,
      chat: chat.id,
      items: approved,
      ...reason,
    });
    if (!saved.ok) return `A aprovação não foi registrada: ${saved.error.message}`;
    return report(branch, by, approved, left);
  }
}
