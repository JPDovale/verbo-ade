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
 * até lá ele vai para um temporário ao lado, e um que não bate com o SHA-256 é jogado fora
 * (`download-corrupt`). As URLs são `https:`; `http:` só no `127.0.0.1` (para reproduzir).
 */
export abstract class DownloadProvider {
  /**
   * Baixa o arquivo, avisando `progress` com quantos bytes já chegaram (e o tamanho dele, quando o
   * servidor diz); devolve o destino.
   */
  abstract fetch(
    remote: Remote,
    progress: (received: number, total: number | null) => void,
  ): Promise<Result<string, AppError>>;
  /**
   * Lê um texto curto da rede (um `.sha256`), de até `maxBytes`: um maior é `download-failed`, e um
   * que não existe (404), `not-found`.
   */
  abstract read(url: string, maxBytes: number): Promise<Result<string, AppError>>;
}
