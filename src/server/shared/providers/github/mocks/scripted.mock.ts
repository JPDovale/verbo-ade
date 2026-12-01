import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  GithubProvider,
  type Check,
  type Checkout,
  type DeviceLogin,
  type OpenedPullRequest,
  type PullRequest,
} from '../github.provider';

/** O roteiro do dublê: como o login começa, como ele termina e quem está conectado depois. */
export interface GithubScript {
  readonly login?: Result<{ url: string; code: string }, AppError>;
  readonly done?: Result<void, AppError>;
  readonly whoami?: Result<string | null, AppError>;
  readonly checkout?: Result<Checkout, AppError>;
  readonly push?: Result<string, AppError>;
  readonly open?: Result<OpenedPullRequest, AppError>;
  /** Os checks de cada olhada, na ordem (a última se repete). */
  readonly checks?: readonly Result<readonly Check[], AppError>[];
  readonly failedLog?: Result<string, AppError>;
  readonly read?: Result<string, AppError>;
  readonly reads?: readonly Result<string, AppError>[];
}

/** Uma chamada ao dublê: o método e o que ele recebeu. */
export type GithubCall =
  | { readonly method: 'login' | 'whoami'; readonly home: string }
  | { readonly method: 'checkout'; readonly folder: string }
  | {
      readonly method: 'push';
      readonly home: string;
      readonly folder: string;
      readonly repository: string;
      readonly branch: string;
    }
  | { readonly method: 'open'; readonly home: string; readonly pull: PullRequest }
  | { readonly method: 'checks'; readonly repository: string; readonly branch: string }
  | { readonly method: 'failedLog'; readonly repository: string; readonly run: string }
  | { readonly method: 'read'; readonly args: readonly string[] }
  | { readonly method: 'pause'; readonly ms: number };

const UNSCRIPTED = { code: 'unscripted', message: 'Fora do roteiro.' };

/**
 * Um GitHub que segue o roteiro dado: o login mostra a página e o código e termina como o roteiro
 * manda (sem `done`, só termina quando cancelado, com erro). Anota cada chamada (`calls`, com a
 * pasta) e os cancelamentos (`cancelled`).
 */
export class ScriptedMock extends GithubProvider {
  readonly calls: GithubCall[] = [];
  private looked = 0;
  private readCount = 0;
  cancelled = 0;

  constructor(private readonly script: GithubScript = {}) {
    super();
  }

  override login(home: string): Promise<Result<DeviceLogin, AppError>> {
    this.calls.push({ method: 'login', home });
    const shown =
      this.script.login ?? ok({ url: 'https://github.com/login/device', code: 'ABCD-1234' });
    if (!shown.ok) return Promise.resolve(shown);
    const { promise: done, resolve: finish } = Promise.withResolvers<Result<void, AppError>>();
    if (this.script.done !== undefined) finish(this.script.done);
    return Promise.resolve(
      ok({
        ...shown.value,
        cancel: () => {
          this.cancelled += 1;
          finish(fail({ code: 'login-cancelled', message: 'O login foi cancelado.' }));
        },
        done,
      }),
    );
  }

  override whoami(home: string): Promise<Result<string | null, AppError>> {
    this.calls.push({ method: 'whoami', home });
    return Promise.resolve(this.script.whoami ?? ok(null));
  }

  override checkout(folder: string): Promise<Result<Checkout, AppError>> {
    this.calls.push({ method: 'checkout', folder });
    return Promise.resolve(
      this.script.checkout ??
        ok({ branch: 'verbo/busca', origin: 'git@github.com:ana/loja.git', dirty: [] }),
    );
  }

  override push(
    home: string,
    folder: string,
    target: { readonly repository: string; readonly branch: string },
  ): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'push', home, folder, ...target });
    return Promise.resolve(this.script.push ?? ok('To https://github.com/ana/loja.git'));
  }

  override open(home: string, pull: PullRequest): Promise<Result<OpenedPullRequest, AppError>> {
    this.calls.push({ method: 'open', home, pull });
    return Promise.resolve(
      this.script.open ?? ok({ url: 'https://github.com/ana/loja/pull/7', created: true }),
    );
  }

  override checks(
    _home: string,
    repository: string,
    branch: string,
  ): Promise<Result<readonly Check[], AppError>> {
    this.calls.push({ method: 'checks', repository, branch });
    const all = this.script.checks ?? [];
    const look = all[Math.min(this.looked, all.length - 1)] ?? fail(UNSCRIPTED);
    this.looked += 1;
    return Promise.resolve(look);
  }

  override failedLog(
    _home: string,
    repository: string,
    run: string,
  ): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'failedLog', repository, run });
    return Promise.resolve(this.script.failedLog ?? fail(UNSCRIPTED));
  }

  override read(_home: string, args: readonly string[]): Promise<Result<string, AppError>> {
    this.calls.push({ method: 'read', args });
    const result = this.script.reads?.[this.readCount];
    this.readCount += 1;
    return Promise.resolve(result ?? this.script.read ?? fail(UNSCRIPTED));
  }

  override pause(ms: number): Promise<Result<void, AppError>> {
    this.calls.push({ method: 'pause', ms });
    return Promise.resolve({ ok: true, value: undefined });
  }
}
