import type { AppError } from '../../../../../shared/kernel/error';
import { fail, type Result } from '../../../../../shared/kernel/result';
import {
  DocumentsProvider,
  type Entry,
  type MarkdownDocument,
  type Tail,
} from '../documents.provider';

/**
 * Repassa as leituras a outro provider e recusa toda gravação com o erro dado: o disco que encheu
 * (ou ficou só de leitura) depois de o arquivo já estar lá.
 */
export class ReadOnlyMock extends DocumentsProvider {
  constructor(
    private readonly inner: DocumentsProvider,
    private readonly error: AppError,
  ) {
    super();
  }

  override list(folder: string): Result<readonly Entry[], AppError> {
    return this.inner.list(folder);
  }

  override readData(path: string): Result<unknown, AppError> {
    return this.inner.readData(path);
  }

  override readMarkdown(path: string): Result<MarkdownDocument, AppError> {
    return this.inner.readMarkdown(path);
  }

  override readText(path: string): Result<string, AppError> {
    return this.inner.readText(path);
  }

  override readTail(path: string, bytes: number): Result<Tail, AppError> {
    return this.inner.readTail(path, bytes);
  }

  override readBytes(path: string): Result<string, AppError> {
    return this.inner.readBytes(path);
  }

  override revision(path: string): Result<string | null, AppError> {
    return this.inner.revision(path);
  }

  override writeData(): Result<string, AppError> {
    return fail(this.error);
  }

  override writeMarkdown(): Result<string, AppError> {
    return fail(this.error);
  }

  override writeText(): Result<string, AppError> {
    return fail(this.error);
  }

  override publish(): Result<string, AppError> {
    return fail(this.error);
  }

  override appendText(): Result<string, AppError> {
    return fail(this.error);
  }

  override appendLine(): Result<string, AppError> {
    return fail(this.error);
  }

  override writeBytes(): Result<string, AppError> {
    return fail(this.error);
  }

  override quarantine(): Result<string, AppError> {
    return fail(this.error);
  }

  override copy(): Result<string, AppError> {
    return fail(this.error);
  }

  override remove(): Result<string, AppError> {
    return fail(this.error);
  }

  override prepare(): Result<string, AppError> {
    return fail(this.error);
  }
}
