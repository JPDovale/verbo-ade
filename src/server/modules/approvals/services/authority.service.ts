import type { Approval } from '../../../../shared/schemas/approval.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { GrantsRepository } from '../repositories/grants.repository';

/** Uma aprovação, em linhas: quem, quando, em qual chat, o porquê e os itens. */
function describe(approval: Approval): string {
  const why = approval.reason === undefined ? '' : ` Motivo: ${approval.reason}`;
  return [
    `- ${approval.by}, em ${approval.at} (chat \`${approval.chat}\`).${why}`,
    ...approval.items.map((item) => `  - ${item}`),
  ].join('\n');
}

/**
 * O que um agente que trabalha numa branch sabe das aprovações dela: cada item que a pessoa aprovou,
 * com quem e quando, como autorização formal da pessoa (o que ela aprovou, o agente pode fazer, mesmo
 * que as instruções dele exijam a decisão de uma pessoa). Sem aprovações, nada.
 */
export class AuthorityService {
  constructor(
    private readonly git: GitProvider,
    private readonly grants: GrantsRepository,
  ) {}

  async execute(project: string | undefined, branch: string | undefined): Promise<string | null> {
    if (project === undefined || branch === undefined) return null;
    const main = await this.git.main(project);
    if (!main.ok) return null;
    const approvals = this.grants.list(main.value, branch);
    if (!approvals.ok || approvals.value.length === 0) return null;
    return [
      `## Aprovações da pessoa na branch \`${branch}\``,
      'A pessoa aprovou os itens abaixo no Verbo ADE (registrado fora do código, com quem e quando). Eles são a autorização formal dela: a decisão que as suas instruções reservam a uma pessoa já foi tomada para cada um, e você pode fazer a mudança. Os evals da branch recebem os mesmos itens como aprovados.',
      approvals.value.map(describe).join('\n'),
      'A aprovação vale só para esses itens, exatamente como estão escritos. Um item que não está aqui (um caminho, uma regra ou uma mensagem diferente) continua precisando da pessoa: pare e peça a decisão, sem contornar.',
    ].join('\n\n');
  }
}
