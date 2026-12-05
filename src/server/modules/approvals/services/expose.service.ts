import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { GrantsRepository } from '../repositories/grants.repository';

/**
 * As aprovações de uma branch no ambiente de um eval ou de uma bateria: `VERBO_APPROVALS` com o
 * caminho da cópia que ele lê (o projeto, a branch, os itens aprovados e cada aprovação, em JSON; o
 * `approvalsViewSchema`). Sem aprovação na branch (ou sem como lê-las), a variável não vai: nada
 * aprovado, e o eval reprova como sempre.
 */
export class ExposeService {
  constructor(
    private readonly git: GitProvider,
    private readonly grants: GrantsRepository,
  ) {}

  async execute(
    project: string | undefined,
    branch: string | null | undefined,
  ): Promise<Record<string, string>> {
    if (project === undefined || branch === null || branch === undefined) return {};
    const main = await this.git.main(project);
    if (!main.ok) return {};
    const file = this.grants.publish(main.value, branch);
    return file.ok && file.value !== null ? { VERBO_APPROVALS: file.value } : {};
  }
}
