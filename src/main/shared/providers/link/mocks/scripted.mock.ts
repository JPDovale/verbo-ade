import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type { ServerInfo } from '../../../../../shared/schemas/wire.schema';
import { LinkProvider, type Link, type Target } from '../link.provider';

type Paired = { token: string; server: ServerInfo };

/** O roteiro da conexão: as respostas de cada operação, consumidas em ordem. */
export interface LinkScript {
  /** Uma por `connect`; acabadas, ele fica `server-offline`. */
  readonly connects?: readonly Result<ServerInfo, AppError>[];
  readonly pair?: Result<Paired, AppError>;
  /** Por canal, uma por `call`; acabadas, `no-reply`. */
  readonly replies?: Readonly<Record<string, readonly Result<unknown, AppError>[]>>;
  /** O estado fixo; sem ele, o que o último `connect` deixou. */
  readonly status?: Result<Link, AppError>;
}

const OFFLINE: Result<never, AppError> = fail({ code: 'server-offline', message: 'Fora do ar.' });

/** Uma conexão que responde o roteiro e registra o que pediram a ela. */
export class ScriptedMock extends LinkProvider {
  readonly calls: unknown[] = [];
  private link: Link = { state: 'offline', server: null, error: null };
  private connected = 0;
  private readonly answered = new Map<string, number>();

  constructor(private readonly script: LinkScript = {}) {
    super();
  }

  override connect(target: Target): Promise<Result<ServerInfo, AppError>> {
    this.calls.push(['connect', target]);
    const result = this.script.connects?.[this.connected] ?? OFFLINE;
    this.connected += 1;
    this.link = result.ok
      ? { state: 'connected', server: result.value, error: null }
      : { state: 'offline', server: null, error: result.error.message };
    return Promise.resolve(result);
  }

  override pair(address: string, code: string): Promise<Result<Paired, AppError>> {
    this.calls.push(['pair', address, code]);
    return Promise.resolve(this.script.pair ?? OFFLINE);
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
    return this.script.status ?? ok(this.link);
  }
}
