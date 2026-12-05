import { sidecarOf } from '../../../../shared/kernel/sidecar';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { ContainersProvider } from '../../../shared/providers/containers/containers.provider';
import type { LogProvider } from '../../../shared/providers/log/log.provider';
import type { PortsProvider } from '../../../shared/providers/ports/ports.provider';
import type { RecordsRepository } from '../repositories/records.repository';

/**
 * A faixa das portas dos sandboxes: abaixo das portas efêmeras do sistema (32768+ no Linux, 49152+
 * no macOS e no Windows), para o sistema não entregar uma delas a outro programa que pede "qualquer
 * porta livre".
 */
const FIRST = 20000;
const LAST = 31999;

/** As portas de cada variável. */
export type Ports = Record<string, number>;

/**
 * Reserva as portas de um sandbox. As reservas ficam no registro do sandbox (no `sandboxes.yaml`) e
 * valem da criação até ele ser apagado, rodando ou não: nenhum outro sandbox as recebe, nem quando
 * dois sobem ao mesmo tempo. Cada pedido espera o anterior terminar (uma fila só no servidor), e
 * conferir as portas e gravá-las no registro (`commit`) acontecem dentro da mesma vez da fila: entre
 * escolher e reservar, ninguém escolhe. Uma porta que o sandbox já tinha fica com ele, se ainda
 * estiver livre ou se quem a ocupa é um container dele mesmo (que ficou de pé quando a aplicação caiu,
 * e que o compose reaproveita na subida); senão (outro programa a pegou), ele ganha outra.
 */
export class LeaseService {
  private queue: Promise<unknown> = Promise.resolve();

  constructor(
    private readonly records: RecordsRepository,
    private readonly ports: PortsProvider,
    private readonly containers: ContainersProvider,
    private readonly log: LogProvider,
  ) {}

  execute<T>(
    id: string,
    names: readonly string[],
    kept: Readonly<Ports>,
    commit: (ports: Ports) => Result<T, AppError>,
  ): Promise<Result<T, AppError>> {
    const turn = this.queue.then(() => this.lease(id, names, kept, commit));
    // A fila segue depois de uma vez que lançou; quem pediu recebe a rejeição, e o registro, o erro.
    this.queue = turn.catch((error: unknown) => {
      this.log.write({
        level: 'error',
        scope: 'sandboxes',
        message: `A reserva de portas de ${id} lançou.`,
        error,
      });
      return null;
    });
    return turn;
  }

  private async lease<T>(
    id: string,
    names: readonly string[],
    kept: Readonly<Ports>,
    commit: (ports: Ports) => Result<T, AppError>,
  ): Promise<Result<T, AppError>> {
    const all = this.records.all();
    if (!all.ok) return all;
    const taken = new Set(
      all.value
        .filter((record) => record.id !== id)
        .flatMap((record) => Object.values(record.ports)),
    );
    const own = all.value.find((record) => record.id === id);
    const picked: Ports = {};
    let cursor = FIRST;
    for (const name of names) {
      const keep = kept[name];
      if (keep !== undefined && !taken.has(keep) && (await this.keeps(keep, own))) {
        picked[name] = keep;
        taken.add(keep);
        continue;
      }
      while (cursor <= LAST && (taken.has(cursor) || !(await this.isFree(cursor)))) cursor += 1;
      if (cursor > LAST)
        return fail({
          code: 'no-free-port',
          message: `Nenhuma porta livre entre ${String(FIRST)} e ${String(LAST)}.`,
        });
      picked[name] = cursor;
      taken.add(cursor);
    }
    return commit(picked);
  }

  /**
   * Se uma porta que o sandbox já tinha fica com ele: livre, ou ocupada por um container dele mesmo
   * (o docker só é consultado quando ela está ocupada).
   */
  private async keeps(port: number, own: SandboxRecord | undefined): Promise<boolean> {
    if (await this.isFree(port)) return true;
    if (own === undefined) return false;
    const published = await this.containers.published(sidecarOf(own));
    return published.ok && published.value.includes(port);
  }

  private async isFree(port: number): Promise<boolean> {
    const free = await this.ports.free(port);
    return free.ok && free.value;
  }
}
