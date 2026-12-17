import type { CommandOutput } from '../../../../shared/kernel/command';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { UpgradeError } from '../../../../shared/schemas/host.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { ProcessesProvider } from '../../../shared/providers/processes/processes.provider';

/** Quanto um passo da instalação (o `tar`, o `install.sh`) pode levar antes de ser parado (ms). */
const STEP_MS = 5 * 60_000;
/** Quanto da saída de erro vai na mensagem. */
const SAID_CHARS = 2_000;

/** Um programa da instalação: qual, com que argumentos e com que ambiente (exato). */
export interface Step {
  readonly command: string;
  readonly args: readonly string[];
  readonly env: Readonly<Record<string, string>>;
}

/** O que o programa disse no erro (o fim), para a mensagem. */
function said(output: CommandOutput): string {
  const text = output.stderr.trim() || output.stdout.trim();
  return text.slice(-SAID_CHARS) || `Saiu com ${String(output.code)}.`;
}

function failed(message: string): Result<never, UpgradeError> {
  return fail({ code: 'install-failed', message });
}

/**
 * Roda um passo da instalação de uma versão, com prazo: passou dele, o programa é parado. Um que não
 * roda, que passa do prazo ou que sai com um código diferente de 0 é a falha da instalação, com o que
 * ele disse; senão, devolve a saída dele.
 */
export class RunService {
  constructor(
    private readonly processes: ProcessesProvider,
    private readonly clock: ClockProvider,
  ) {}

  async execute(step: Step): Promise<Result<string, UpgradeError>> {
    const running = this.processes.start(step.command, step.args, step.env);
    if (!running.ok) return failed(running.error.message);
    const late = this.clock.sleep(STEP_MS).then(() => null);
    const ended = await Promise.race([running.value.exit, late]);
    if (ended === null) {
      running.value.kill();
      return failed(`${step.command} passou de ${String(STEP_MS / 60_000)} min e foi parado.`);
    }
    if (!ended.ok) return failed(ended.error.message);
    return ended.value.code === 0 ? ok(ended.value.stdout) : failed(said(ended.value));
  }
}
