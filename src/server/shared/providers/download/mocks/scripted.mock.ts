import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DownloadProvider, type Remote } from '../download.provider';

/**
 * Downloads de mentira: cada um avisa os bytes dados pela spec (um número, ou os passos, o último
 * sendo o tamanho) e termina com o erro dela (pelo nome do arquivo) ou bem. Os textos curtos (`read`)
 * vêm por URL: o texto, ou o erro; sem nada, `not-found`. Guarda o que foi pedido; `hold` segura cada
 * download até `release`.
 */
export class ScriptedMock extends DownloadProvider {
  readonly fetched: Remote[] = [];
  readonly reads: string[] = [];
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly sizes: Readonly<Record<string, number | readonly number[]>> = {},
    private readonly errors: Readonly<Record<string, AppError>> = {},
    private readonly hold = false,
    private readonly texts: Readonly<Record<string, string | AppError>> = {},
  ) {
    super();
  }

  /** Solta os downloads que estão segurados. */
  release(): void {
    this.waiting.splice(0).forEach((resume) => resume());
  }

  override async fetch(
    remote: Remote,
    progress: (received: number, total: number | null) => void,
  ): Promise<Result<string, AppError>> {
    this.fetched.push(remote);
    if (this.hold)
      await new Promise<void>((resume) => {
        this.waiting.push(resume);
      });
    const name = remote.target.split('/').at(-1) ?? '';
    const steps = [this.sizes[name] ?? 0].flat();
    const total = steps.at(-1) ?? 0;
    steps.forEach((received) => progress(received, total));
    const error = this.errors[name];
    return error ? fail(error) : ok(remote.target);
  }

  override read(url: string): Promise<Result<string, AppError>> {
    this.reads.push(url);
    const text = this.texts[url] ?? { code: 'not-found', message: `${url} não existe.` };
    return Promise.resolve(typeof text === 'string' ? ok(text) : fail(text));
  }
}
