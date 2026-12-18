import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import { thrown } from '../../../../shared/kernel/log';
import type { Result } from '../../../../shared/kernel/result';
import type { SpeechModel, SpeechModelId } from '../../../../shared/schemas/transcription.schema';
import type {
  DownloadProvider,
  Remote,
} from '../../../shared/providers/download/download.provider';
import type { ModelRepository } from '../repositories/model.repository';

/**
 * Começa a baixar o que falta do modelo de fala pedido (sem ele, o escolhido), em segundo plano, um
 * arquivo depois do outro; o pedido volta na hora com o estado dele. Um modelo pronto ou um download
 * dele já andando não começa outro; modelos diferentes baixam ao mesmo tempo, cada um com o seu.
 */
export class DownloadService {
  constructor(
    private readonly model: ModelRepository,
    private readonly download: DownloadProvider,
  ) {}

  execute(model?: SpeechModelId): Result<SpeechModel, AppError> {
    const id = model ?? this.model.selected();
    const missing = this.model.missing(id);
    if (!missing.ok) return missing;
    if (missing.value.length === 0 || !this.model.begin(id)) return this.model.state(id);
    background(
      () => this.fetch(id, missing.value),
      (error) => this.model.end(id, thrown(error)),
    );
    return this.model.state(id);
  }

  private async fetch(id: SpeechModelId, remotes: readonly Remote[]): Promise<void> {
    for (const remote of remotes) {
      const fetched = await this.download.fetch(remote, (received) =>
        this.model.advance(id, remote.target, received),
      );
      if (!fetched.ok) return this.model.end(id, fetched.error.message);
    }
    this.model.end(id, null);
  }
}
