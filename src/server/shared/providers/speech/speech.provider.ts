import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * Os arquivos de um modelo de fala, pelo caminho absoluto de cada um, conforme a família dele: um
 * transdutor (como o Parakeet) ou um Whisper.
 */
export type SpeechFiles =
  | {
      readonly family: 'transducer';
      readonly encoder: string;
      readonly decoder: string;
      readonly joiner: string;
      readonly tokens: string;
    }
  | {
      readonly family: 'whisper';
      readonly encoder: string;
      readonly decoder: string;
      readonly tokens: string;
    };

/**
 * Um modelo de fala que roda nesta máquina, sem rede: ouve trechos de áudio (PCM de 16 bits, mono)
 * e devolve o que foi dito, um trecho depois do outro, num texto só. A transcrição não segura o
 * servidor: ela roda fora do laço de eventos. As decodificações correm uma por vez no servidor
 * inteiro: um pedido que chega com outra em andamento espera a vez dele.
 */
export abstract class SpeechProvider {
  /**
   * Deixa o modelo na memória (carrega, se ainda não está) e renova o prazo dele, sem ouvir nada:
   * a gravação no ar o pede para a transcrição não esperar pelo carregamento.
   */
  abstract load(files: SpeechFiles, rate: number): Promise<Result<SpeechFiles, AppError>>;

  abstract transcribe(
    files: SpeechFiles,
    segments: readonly Int16Array[],
    rate: number,
  ): Promise<Result<string, AppError>>;
}
