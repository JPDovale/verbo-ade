import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import { thrown } from '../../../../shared/kernel/log';
import type { Result } from '../../../../shared/kernel/result';
import type { SpeechModel } from '../../../../shared/schemas/transcription.schema';
import type {
  DownloadProvider,
  Remote,
} from '../../../shared/providers/download/download.provider';
import type { ModelRepository } from '../repositories/model.repository';

/**
 * Começa a baixar o que falta do modelo de fala, em segundo plano, um arquivo depois do outro; o
 * pedido volta na hora com o estado. Um modelo pronto ou um download já andando não começa outro.
 */
export class DownloadService {
  constructor(
    private readonly model: ModelRepository,
    private readonly download: DownloadProvider,
  ) {}

  execute(): Result<SpeechModel, AppError> {
    const missing = this.model.missing();
    if (!missing.ok) return missing;
    if (missing.value.length === 0 || !this.model.begin()) return this.model.state();
    background(
      () => this.fetch(missing.value),
      (error) => this.model.end(thrown(error)),
    );
    return this.model.state();
  }

  private async fetch(remotes: readonly Remote[]): Promise<void> {
    for (const remote of remotes) {
      const fetched = await this.download.fetch(remote, (received) =>
        this.model.advance(remote.target, received),
      );
      if (!fetched.ok) return this.model.end(fetched.error.message);
    }
    this.model.end(null);
  }
}
