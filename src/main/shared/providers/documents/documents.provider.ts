import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/** Uma entrada de uma pasta. */
export interface Entry {
  readonly name: string;
  readonly kind: 'file' | 'folder';
}

/** Um Markdown com frontmatter: os dados do frontmatter (ainda sem validar) e o corpo. */
export interface MarkdownDocument {
  readonly data: unknown;
  readonly body: string;
}

/**
 * Os arquivos de uma raiz (a pasta de configuração ou a privada), sempre por caminho relativo a
 * ela: nada fora da raiz é lido ou escrito. YAML e JSON são lidos e escritos já como dados.
 */
export abstract class DocumentsProvider {
  /** As entradas de uma pasta; nenhuma quando ela não existe. */
  abstract list(folder: string): Result<readonly Entry[], AppError>;
  /** Os dados de um `.yaml`/`.yml`/`.json` (`not-found` quando o arquivo não existe). */
  abstract readData(path: string): Result<unknown, AppError>;
  abstract writeData(path: string, data: unknown): Result<string, AppError>;
  /** Um `.md` com frontmatter YAML. */
  abstract readMarkdown(path: string): Result<MarkdownDocument, AppError>;
  abstract writeMarkdown(path: string, document: MarkdownDocument): Result<string, AppError>;
  /** Apaga um arquivo ou uma pasta inteira (nada a fazer quando não existe). */
  abstract remove(path: string): Result<string, AppError>;
  /** Cria a pasta (e as de cima) e devolve o caminho absoluto dela. */
  abstract prepare(folder: string): Result<string, AppError>;
}
