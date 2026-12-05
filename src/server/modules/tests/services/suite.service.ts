import { testsEvents } from '../../../../shared/contracts/tests.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { plain } from '../../../../shared/kernel/terminal';
import type { SandboxRecord, Suite, SuiteResult } from '../../../../shared/schemas/sandbox.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { SupervisorProvider } from '../../../shared/providers/supervisor/supervisor.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { RunsRepository } from '../../sandboxes/repositories/runs.repository';

/** O tanto do fim da saída de uma bateria que vai no resultado. */
const TAIL = 6000;

/** Os segundos entre duas horas ISO. */
function secondsBetween(start: string, end: string): number {
  return Math.max(0, Math.round((Date.parse(end) - Date.parse(start)) / 100) / 10);
}

/** Como uma bateria terminou: passou do limite, passou (código 0) ou falhou. */
function statusOf(expired: boolean, code: number | null): SuiteResult['status'] {
  if (expired) return 'timeout';
  return code === 0 ? 'passed' : 'failed';
}

/**
 * Roda uma bateria na cópia de uma vaga, com o limite de tempo dela: a saída vai para a da vaga
 * (que a execução guarda), e o resultado diz se passou (código 0), falhou ou passou do limite, em
 * quanto tempo, e o fim do que ela escreveu.
 */
export class SuiteService {
  constructor(
    private readonly runs: RunsRepository,
    private readonly supervisor: SupervisorProvider,
    private readonly clock: ClockProvider,
    /** Com o transporte, cada pedaço da saída é avisado (`tests:wrote`, com o id da execução). */
    private readonly transport?: TransportProvider,
  ) {}

  async execute(
    slot: SandboxRecord,
    suite: Suite,
    env: Readonly<Record<string, string>>,
    /** A execução da fila de que a bateria faz parte (o aviso da saída vai com ela). */
    run?: string,
  ): Promise<Result<SuiteResult, AppError>> {
    const wrote = (): void => {
      if (run !== undefined) this.transport?.publish(testsEvents.wrote, { id: run }, run);
    };
    const start = this.clock.now();
    if (!start.ok) return start;
    this.runs.append(slot.id, `▸ ${suite.id}: ${suite.run}\n`);
    wrote();
    const spawned = this.supervisor.spawn(suite.run, slot.path, env, suite.timeout);
    if (!spawned.ok) return spawned;
    // O fim da saída desta bateria, guardado à parte (a saída da vaga perde o começo quando cresce).
    const own = { text: '' };
    spawned.value.onOutput((text) => {
      this.runs.append(slot.id, text);
      wrote();
      const grown = own.text + text;
      own.text = grown.length > TAIL ? grown.slice(grown.length - TAIL) : grown;
    });
    this.runs.bind(slot.id, spawned.value);
    const code = await spawned.value.exit;
    this.runs.bind(slot.id, undefined);
    const end = this.clock.now();
    const expired = spawned.value.expired();
    this.runs.append(
      slot.id,
      `▸ ${suite.id}: ${expired ? 'passou do limite' : `código ${String(code)}`}\n`,
    );
    wrote();
    return ok({
      suite: suite.id,
      status: statusOf(expired, code),
      code,
      seconds: end.ok ? secondsBetween(start.value, end.value) : 0,
      // Limpo: vai para o resultado, que os agentes leem.
      tail: plain(own.text),
    });
  }
}
