import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { ChooseService } from './choose.service';
import type { LookService } from './look.service';
import type { Owner } from './register.service';
import type { StopService } from './stop.service';

/** Entre uma olhada no estado e outra, esperando a aplicação parar. */
const POLL_MS = 2000;
/** Quantas olhadas esperar a aplicação parar (1 min). */
const LOOKS = 30;

/**
 * Troca os serviços dos composes que sobem no sandbox de uma pasta: grava a escolha e, se ela mudou
 * com a aplicação subindo ou no ar, a para (com os containers) e espera parar, para a próxima subida
 * já usar a escolha nova. Devolve o sandbox, com a escolha.
 */
export class SwitchService {
  constructor(
    private readonly choose: ChooseService,
    private readonly look: LookService,
    private readonly stop: StopService,
    private readonly clock: ClockProvider,
  ) {}

  async execute(
    folder: string,
    services: readonly string[] | null,
    owner?: Owner,
  ): Promise<Result<SandboxRecord, AppError>> {
    const chosen = await this.choose.execute(folder, services, owner);
    if (!chosen.ok) return chosen;
    const { record, changed } = chosen.value;
    if (!changed || !this.busy(record.path)) return ok(record);
    const stopped = await this.stop.execute(record.id);
    if (!stopped.ok) return stopped;
    return await this.halted(record);
  }

  /** Se a aplicação da pasta está preparando, subindo, no ar ou parando. */
  private busy(path: string): boolean {
    const status = this.look.execute(path)?.sandbox.status;
    return status !== undefined && status !== 'stopped' && status !== 'failed';
  }

  /** Espera o pedido de parar ser atendido (o estado deixa de ser `stopping`). */
  private async halted(record: SandboxRecord): Promise<Result<SandboxRecord, AppError>> {
    for (let look = 1; look <= LOOKS; look += 1) {
      if (this.look.execute(record.path)?.sandbox.status !== 'stopping') return ok(record);
      const slept = await this.clock.sleep(POLL_MS);
      if (!slept.ok) return slept;
    }
    return fail({
      code: 'not-stopped',
      message: 'A aplicação não parou para subir com os serviços novos: veja sandbox_status.',
    });
  }
}
