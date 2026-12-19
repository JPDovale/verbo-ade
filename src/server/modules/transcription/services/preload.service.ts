import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { SAMPLE_RATE } from '../../../../shared/schemas/transcription.schema';
import type { SpeechProvider } from '../../../shared/providers/speech/speech.provider';
import type { HeardRepository } from '../repositories/heard.repository';
import type { ModelRepository } from '../repositories/model.repository';

/**
 * Prepara a gravação que começa: esquece o que se ouviu da anterior, guarda o modelo escolhido como
 * o dela (ele vale para a gravação inteira, mesmo que a escolha mude no meio) e, com ele pronto,
 * começa a carregá-lo em segundo plano, para a transcrição não esperar por ele. Volta na hora, sem
 * esperar o carregamento; sem o modelo, não carrega nada. Devolve se o carregamento começou.
 */
export class PreloadService {
  constructor(
    private readonly heard: HeardRepository,
    private readonly model: ModelRepository,
    private readonly speech: SpeechProvider,
  ) {}

  execute(): Result<boolean, AppError> {
    this.heard.discard();
    const id = this.model.selected();
    this.model.hold(id);
    const state = this.model.state(id);
    if (!state.ok) return state;
    if (state.value.status !== 'ready') return ok(false);
    const files = this.model.files(id);
    if (!files.ok) return files;
    background(
      () => this.speech.load(files.value, SAMPLE_RATE),
      () => {
        // O ouvido não rejeita: um modelo que não carrega aparece na transcrição.
      },
    );
    return ok(true);
  }
}
