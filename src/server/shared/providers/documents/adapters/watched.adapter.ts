import type { AppError } from '../../../../../shared/kernel/error';
import type { Result } from '../../../../../shared/kernel/result';
import {
  DocumentsProvider,
  type Entry,
  type MarkdownDocument,
  type Tail,
} from '../documents.provider';

/**
 * Repassa tudo a outro provider e avisa cada gravação que deu certo (escrita, acréscimo, remoção ou
 * quarentena), com o caminho dela: quem ouve sabe o que mudou sem cada repository ter de dizer.
 */
export class WatchedAdapter extends DocumentsProvider {
  constructor(
    private readonly inner: DocumentsProvider,
    private readonly written: (path: string) => void,
  ) {
    super();
  }

  /** Avisa a gravação do caminho quando ela deu certo, e devolve o resultado dela. */
  private told<T>(path: string, result: Result<T, AppError>): Result<T, AppError> {
    if (result.ok) this.written(path);
    return result;
  }

  override list(folder: string): Result<readonly Entry[], AppError> {
    return this.inner.list(folder);
  }

  override readData(path: string): Result<unknown, AppError> {
    return this.inner.readData(path);
  }

  override writeData(path: string, data: unknown, backup?: boolean): Result<string, AppError> {
    return this.told(path, this.inner.writeData(path, data, backup));
  }

  override readMarkdown(path: string): Result<MarkdownDocument, AppError> {
    return this.inner.readMarkdown(path);
  }

  override writeMarkdown(
    path: string,
    document: MarkdownDocument,
    backup?: boolean,
  ): Result<string, AppError> {
    return this.told(path, this.inner.writeMarkdown(path, document, backup));
  }

  override readText(path: string): Result<string, AppError> {
    return this.inner.readText(path);
  }

  override writeText(path: string, text: string): Result<string, AppError> {
    return this.told(path, this.inner.writeText(path, text));
  }

  override publish(path: string, text: string, exclusive?: boolean): Result<string, AppError> {
    return this.told(path, this.inner.publish(path, text, exclusive));
  }

  override appendText(path: string, text: string): Result<string, AppError> {
    return this.told(path, this.inner.appendText(path, text));
  }

  override appendLine(path: string, line: string): Result<string, AppError> {
    return this.told(path, this.inner.appendLine(path, line));
  }

  override readTail(path: string, bytes: number): Result<Tail, AppError> {
    return this.inner.readTail(path, bytes);
  }

  override quarantine(path: string): Result<string, AppError> {
    return this.told(path, this.inner.quarantine(path));
  }

  override revision(path: string): Result<string | null, AppError> {
    return this.inner.revision(path);
  }

  override readBytes(path: string): Result<string, AppError> {
    return this.inner.readBytes(path);
  }

  override writeBytes(path: string, data: string): Result<string, AppError> {
    return this.told(path, this.inner.writeBytes(path, data));
  }

  override copy(from: string, to: string): Result<string, AppError> {
    return this.told(to, this.inner.copy(from, to));
  }

  override remove(path: string): Result<string, AppError> {
    return this.told(path, this.inner.remove(path));
  }

  override prepare(folder: string): Result<string, AppError> {
    return this.inner.prepare(folder);
  }
}
