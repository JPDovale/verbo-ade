import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Um arquivo a baixar: de onde, para onde (caminho absoluto) e o SHA-256 que ele tem de ter. */
export interface Remote {
  readonly url: string;
  readonly target: string;
  readonly sha256: string;
}

/**
 * Baixa arquivos grandes da rede para o disco. O arquivo só aparece no destino inteiro e conferido:
 * até lá ele vai para um temporário ao lado, e um que não bate com o SHA-256 é jogado fora.
 */
export abstract class DownloadProvider {
  /** Baixa o arquivo, avisando `progress` com quantos bytes já chegaram; devolve o destino. */
  abstract fetch(
    remote: Remote,
    progress: (received: number) => void,
  ): Promise<Result<string, AppError>>;
}
