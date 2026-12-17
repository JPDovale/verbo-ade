import { remotesContract } from '../../../../shared/contracts/remotes.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, type Result } from '../../../../shared/kernel/result';
import { tolerate } from '../../../../shared/kernel/tolerant';
import { LOCAL_MACHINE } from '../../../../shared/schemas/remote.schema';
import type { FleetProvider, FleetSync } from '../../../shared/providers/fleet/fleet.provider';

/**
 * Põe as conexões de acordo com a lista de máquinas remotas, que mora no servidor desta máquina: lê
 * a lista nele e reconcilia a frota (abre as novas, fecha as que saíram). Uma lista que não se lê
 * não mexe em conexão nenhuma: as que existem ficam. Os pedidos andam em fila, um atrás do outro:
 * cada um lê a lista depois de o anterior ter sido aplicado, então o último pedido é o que vale.
 */
export class SyncService {
  /** O pedido de antes, que o próximo espera acabar. */
  private last: Promise<unknown> = Promise.resolve();

  constructor(private readonly fleet: FleetProvider) {}

  execute(): Promise<Result<FleetSync, AppError>> {
    const turn = this.last.then(() => this.reconcile());
    this.last = turn;
    return turn;
  }

  private async reconcile(): Promise<Result<FleetSync, AppError>> {
    const listed = await this.fleet.call(LOCAL_MACHINE, remotesContract.list.channel, {});
    if (!listed.ok) return listed;
    const list = tolerate(remotesContract.list.output, listed.value);
    if (!list.success) return fail({ code: 'invalid-output', message: describeIssues(list.error) });
    return this.fleet.sync(list.data.remotes);
  }
}
