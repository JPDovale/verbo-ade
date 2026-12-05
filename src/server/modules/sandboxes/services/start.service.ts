import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { Sandbox } from '../../../../shared/schemas/sandbox.schema';
import type { LogProvider } from '../../../shared/providers/log/log.provider';
import type { LaunchService } from './launch.service';
import type { PrepareService } from './prepare.service';
import type { ViewService } from './view.service';

/**
 * Sobe a aplicação de um sandbox: com as portas reservadas, segue subindo sem fazer a pessoa esperar
 * (o estado conta como vai). Um sandbox que já está subindo ou no ar fica como está.
 */
export class StartService {
  constructor(
    private readonly prepare: PrepareService,
    private readonly launch: LaunchService,
    private readonly view: ViewService,
    private readonly log: LogProvider,
  ) {}

  async execute(id: string): Promise<Result<Sandbox, AppError>> {
    const prepared = await this.prepare.execute(id);
    if (!prepared.ok) return prepared;
    const { record, plan } = prepared.value;
    if (plan !== null)
      background(
        () => this.launch.execute(record, plan),
        (error) => {
          this.log.write({
            level: 'error',
            scope: 'sandboxes',
            message: `A subida de ${id} lançou.`,
            error,
          });
        },
      );
    return ok(this.view.execute(record));
  }
}
