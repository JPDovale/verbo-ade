import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DownloadProvider, type Remote } from '../download.provider';

/**
 * Downloads de mentira: cada um avisa os bytes dados pela spec e termina com o erro dela (pelo nome
 * do arquivo) ou bem. Guarda o que foi pedido; `hold` segura cada download até `release`.
 */
export class ScriptedMock extends DownloadProvider {
  readonly fetched: Remote[] = [];
  private readonly waiting: (() => void)[] = [];

  constructor(
    private readonly sizes: Readonly<Record<string, number>> = {},
    private readonly errors: Readonly<Record<string, AppError>> = {},
    private readonly hold = false,
  ) {
    super();
  }

  /** Solta os downloads que estão segurados. */
  release(): void {
    this.waiting.splice(0).forEach((resume) => resume());
  }

  override async fetch(
    remote: Remote,
    progress: (received: number) => void,
  ): Promise<Result<string, AppError>> {
    this.fetched.push(remote);
    if (this.hold)
      await new Promise<void>((resume) => {
        this.waiting.push(resume);
      });
    const name = remote.target.split('/').at(-1) ?? '';
    progress(this.sizes[name] ?? 0);
    const error = this.errors[name];
    return error ? fail(error) : ok(remote.target);
  }
}
