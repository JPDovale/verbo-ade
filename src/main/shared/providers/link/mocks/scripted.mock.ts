import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { ServerInfo } from '../../../../../shared/schemas/wire.schema';
import { LinkProvider, type Link } from '../link.provider';

/** O roteiro da conexão: as respostas de cada operação, consumidas em ordem. */
export interface LinkScript {
  /** Uma por `connect`; acabadas, ele fica `server-offline`. */
  readonly connects?: readonly Result<ServerInfo, AppError>[];
  /** Por canal, uma por `call`; acabadas, `no-reply`. */
  readonly replies?: Readonly<Record<string, readonly Result<unknown, AppError>[]>>;
  /** O estado fixo; sem ele, o que o último `connect` deixou. */
  readonly status?: Result<Link, AppError>;
  /** Os estados em sequência, um por `status` (a conexão ainda `connecting`, depois de volta); acabados, o de cima. */
  readonly states?: readonly Result<Link, AppError>[];
  /** Uma por `dropped`; acabadas, a queda não vem (a espera não acaba). */
  readonly drops?: readonly Result<boolean, AppError>[];
}

const OFFLINE: Result<never, AppError> = fail({ code: 'server-offline', message: 'Fora do ar.' });

/** A queda que não vem: a espera por ela nunca acaba. */
function never(): void {
  // Nada a fazer.
}

/** Uma conexão que responde o roteiro e registra o que pediram a ela. */
export class ScriptedMock extends LinkProvider {
  readonly calls: unknown[] = [];
  private link: Link = { state: 'offline', server: null, error: null };
  private connected = 0;
  private read = 0;
  private waited = 0;
  private readonly answered = new Map<string, number>();

  constructor(private readonly script: LinkScript = {}) {
    super();
  }

  override connect(): Promise<Result<ServerInfo, AppError>> {
    this.calls.push(['connect']);
    const result = this.script.connects?.[this.connected] ?? OFFLINE;
    this.connected += 1;
    this.link = result.ok
      ? { state: 'connected', server: result.value, error: null }
      : { state: 'offline', server: null, error: result.error.message };
    return Promise.resolve(result);
  }

  override call(channel: string, input: unknown): Promise<Result<unknown, AppError>> {
    this.calls.push(['call', channel, input]);
    const index = this.answered.get(channel) ?? 0;
    this.answered.set(channel, index + 1);
    return Promise.resolve(
      this.script.replies?.[channel]?.[index] ??
        fail({ code: 'no-reply', message: `Sem resposta para ${channel}.` }),
    );
  }

  override status(): Result<Link, AppError> {
    const state = this.script.states?.[this.read];
    this.read += 1;
    return state ?? this.script.status ?? ok(this.link);
  }

  override dropped(): Promise<Result<boolean, AppError>> {
    this.calls.push(['dropped']);
    const drop = this.script.drops?.[this.waited];
    this.waited += 1;
    return drop ? Promise.resolve(drop) : new Promise(never);
  }

  private readonly listeners: ((channel: string, data: unknown) => void)[] = [];

  override listen(listener: (channel: string, data: unknown) => void): Result<boolean, AppError> {
    this.listeners.push(listener);
    return ok(true);
  }

  /** Um evento chega do servidor (como faria o quadro `event`). */
  push(channel: string, data: unknown): void {
    this.listeners.forEach((listener) => listener(channel, data));
  }

  private readonly watchers: (() => void)[] = [];

  override watch(listener: () => void): Result<boolean, AppError> {
    this.watchers.push(listener);
    return ok(true);
  }

  /** O estado da conexão muda para `link` (como faria uma queda, ou a volta dela). */
  change(link: Link): void {
    this.link = link;
    this.watchers.forEach((watcher) => watcher());
  }

  override close(): Result<boolean, AppError> {
    this.calls.push(['close']);
    this.link = { state: 'offline', server: null, error: null };
    return ok(true);
  }
}
