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
  /** Um arquivo de texto qualquer (`not-found` quando ele não existe). */
  abstract readText(path: string): Result<string, AppError>;
  /** Grava o texto inteiro (criando as pastas de cima). */
  abstract writeText(path: string, text: string): Result<string, AppError>;
  /** Publica o texto inteiro. Em modo exclusivo, só aceita um arquivo existente se for idêntico. */
  abstract publish(path: string, text: string, exclusive?: boolean): Result<string, AppError>;
  /** Acrescenta o texto ao fim do arquivo, sem reescrever o resto (criando-o, se faltar). */
  abstract appendText(path: string, text: string): Result<string, AppError>;
  /** Os bytes de um arquivo, em base64 (`not-found` quando ele não existe). */
  abstract readBytes(path: string): Result<string, AppError>;
  /** Grava os bytes dados em base64 (criando as pastas de cima). */
  abstract writeBytes(path: string, data: string): Result<string, AppError>;
  /** Apaga um arquivo ou uma pasta inteira (nada a fazer quando não existe). */
  abstract remove(path: string): Result<string, AppError>;
  /** Cria a pasta (e as de cima) e devolve o caminho absoluto dela. */
  abstract prepare(folder: string): Result<string, AppError>;
}
