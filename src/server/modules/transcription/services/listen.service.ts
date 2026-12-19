import { background } from '../../../../shared/kernel/background';
import type { AppError } from '../../../../shared/kernel/error';
import { thrown } from '../../../../shared/kernel/log';
import { decodePcm, speechCut } from '../../../../shared/kernel/pcm';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { SAMPLE_RATE } from '../../../../shared/schemas/transcription.schema';
import type { SpeechFiles, SpeechProvider } from '../../../shared/providers/speech/speech.provider';
import type { HeardRepository } from '../repositories/heard.repository';
import type { ModelRepository } from '../repositories/model.repository';
import type { RecordingsRepository } from '../repositories/recordings.repository';

/** As amostras de um pedaço em base64 (o byte solto no fim sai, como no áudio inteiro). */
function samplesOf(data: string): Result<Int16Array, AppError> {
  try {
    return ok(decodePcm([data]));
  } catch (error) {
    return fail({
      code: 'audio-invalid',
      message: `O pedaço do áudio não se lê: ${thrown(error)}`,
    });
  }
}

/**
 * Ouve a gravação no ar enquanto ela grava, para que parar só espere o último trecho: cada pedaço
 * que chega (já gravado no disco) entra no fim do trecho em aberto, e o trecho que passa de 25 s
 * fecha no ponto mais quieto, como no áudio inteiro, e vai ao modelo em segundo plano, um de cada
 * vez. Sem trecho fechado esperando nem com o modelo, o trecho em aberto inteiro vai como prévia,
 * só para o texto provisório aparecer cedo: no máximo uma por vez, e os pedaços que chegam com ela no
 * ar não pedem outra (quando ela volta, sai uma nova, se o trecho cresceu). Cada pedaço também mantém
 * o modelo na memória. Uma gravação que não está no ar, ou sem o modelo pronto, não é ouvida; um erro
 * do modelo num trecho fechado faz a transcrição ouvir tudo de novo, ao parar (um erro na prévia não:
 * o texto final não depende dela). Devolve `true` quando o pedaço entrou no que se ouve.
 */
export class ListenService {
  constructor(
    private readonly recordings: RecordingsRepository,
    private readonly model: ModelRepository,
    private readonly heard: HeardRepository,
    private readonly speech: SpeechProvider,
  ) {}

  execute(id: string, sequence: number, data: string): Result<boolean, AppError> {
    const files = this.files(id);
    if (!files.ok) return files;
    if (files.value === null) return ok(false);
    const model = files.value;
    background(
      () => this.load(id, model),
      () => this.heard.invalidate(id),
    );
    const samples = samplesOf(data);
    if (!samples.ok) {
      this.heard.invalidate(id);
      return samples;
    }
    let open = this.heard.join(id, sequence, samples.value);
    if (open === undefined) return ok(false);
    for (
      let cut = speechCut(open, 0, SAMPLE_RATE);
      cut !== undefined;
      cut = speechCut(open, 0, SAMPLE_RATE)
    )
      open = this.heard.close(id, cut);
    this.hear(id, model);
    return ok(true);
  }

  /**
   * Os arquivos do modelo da gravação (o escolhido quando ela começou), quando ela está no ar e o
   * modelo está pronto (`null` senão).
   */
  private files(id: string): Result<SpeechFiles | null, AppError> {
    const read = this.recordings.read(id);
    if (!read.ok) return read;
    if (read.value.status !== 'recording') return ok(null);
    const model = this.model.held();
    const state = this.model.state(model);
    if (!state.ok) return state;
    return state.value.status === 'ready' ? this.model.files(model) : ok(null);
  }

  /** Mantém o modelo na memória (um modelo que não carrega faz a transcrição ouvir tudo de novo). */
  private async load(id: string, files: SpeechFiles): Promise<void> {
    const loaded = await this.speech.load(files, SAMPLE_RATE);
    if (!loaded.ok) this.heard.invalidate(id);
  }

  /**
   * Manda ao modelo o próximo trecho fechado, se nenhum outro está com ele; quando volta, o seguinte.
   * Sem nenhum para mandar, a prévia do trecho em aberto.
   */
  private hear(id: string, files: SpeechFiles): void {
    const segment = this.heard.next(id);
    if (segment === undefined) {
      this.foresee(id, files);
      return;
    }
    const hearing = this.speech.transcribe(files, [segment], SAMPLE_RATE);
    this.heard.hear(id, hearing);
    background(
      async () => {
        const heard = await hearing;
        if (!heard.ok) {
          this.heard.invalidate(id);
          return;
        }
        this.heard.keep(id, heard.value);
        this.again(id);
      },
      () => this.heard.invalidate(id),
    );
  }

  /**
   * Manda ao modelo o trecho em aberto inteiro, como prévia, quando ele pode ir (no máximo uma no ar);
   * quando ela volta, o que vier depois. Uma prévia que falha não invalida o que se ouviu.
   */
  private foresee(id: string, files: SpeechFiles): void {
    const tail = this.heard.tail(id);
    if (tail === undefined) return;
    background(
      async () => {
        const seen = await this.speech.transcribe(files, [tail], SAMPLE_RATE);
        if (seen.ok) this.heard.preview(id, seen.value);
        else this.heard.unseen(id);
        this.again(id);
      },
      () => this.heard.unseen(id),
    );
  }

  /** Com a gravação ainda no ar, manda ao modelo o que vier depois (um trecho fechado ou a prévia). */
  private again(id: string): void {
    const still = this.files(id);
    if (still.ok && still.value !== null) this.hear(id, still.value);
  }
}
