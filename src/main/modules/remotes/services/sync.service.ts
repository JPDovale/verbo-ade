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
 * não mexe em conexão nenhuma.
 */
export class SyncService {
  constructor(private readonly fleet: FleetProvider) {}

  async execute(): Promise<Result<FleetSync, AppError>> {
    const listed = await this.fleet.call(LOCAL_MACHINE, remotesContract.list.channel, {});
    if (!listed.ok) return listed;
    const list = tolerate(remotesContract.list.output, listed.value);
    if (!list.success) return fail({ code: 'invalid-output', message: describeIssues(list.error) });
    return this.fleet.sync(list.data.remotes);
  }
}
