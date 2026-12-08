import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Os arquivos de um modelo de fala (um transdutor), pelo caminho absoluto de cada um. */
export interface SpeechFiles {
  readonly encoder: string;
  readonly decoder: string;
  readonly joiner: string;
  readonly tokens: string;
}

/**
 * Um modelo de fala que roda nesta máquina, sem rede: ouve trechos de áudio (PCM de 16 bits, mono)
 * e devolve o que foi dito, um trecho depois do outro, num texto só. A transcrição não segura o
 * servidor: ela roda fora do laço de eventos.
 */
export abstract class SpeechProvider {
  abstract transcribe(
    files: SpeechFiles,
    segments: readonly Int16Array[],
    rate: number,
  ): Promise<Result<string, AppError>>;
}
