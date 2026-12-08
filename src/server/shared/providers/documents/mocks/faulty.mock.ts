import type { AppError } from '../../../../../shared/kernel/error';
import { fail, type Result } from '../../../../../shared/kernel/result';
import {
  DocumentsProvider,
  type Entry,
  type MarkdownDocument,
  type Tail,
} from '../documents.provider';

/** Repassa tudo a outro provider, menos os caminhos roteirizados, que falham com o erro dado. */
export class FaultyMock extends DocumentsProvider {
  constructor(
    private readonly inner: DocumentsProvider,
    private readonly failures: Readonly<Record<string, AppError>>,
  ) {
    super();
  }

  private failureOf(path: string): Result<never, AppError> | undefined {
    const error = this.failures[path];
    return error === undefined ? undefined : fail(error);
  }

  override list(folder: string): Result<readonly Entry[], AppError> {
    return this.failureOf(folder) ?? this.inner.list(folder);
  }

  override readData(path: string): Result<unknown, AppError> {
    return this.failureOf(path) ?? this.inner.readData(path);
  }

  override writeData(path: string, data: unknown, backup?: boolean): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.writeData(path, data, backup);
  }

  override readMarkdown(path: string): Result<MarkdownDocument, AppError> {
    return this.failureOf(path) ?? this.inner.readMarkdown(path);
  }

  override writeMarkdown(
    path: string,
    document: MarkdownDocument,
    backup?: boolean,
  ): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.writeMarkdown(path, document, backup);
  }

  override readText(path: string): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.readText(path);
  }

  override writeText(path: string, text: string): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.writeText(path, text);
  }

  override publish(path: string, text: string, exclusive?: boolean): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.publish(path, text, exclusive);
  }

  override appendText(path: string, text: string): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.appendText(path, text);
  }

  override readBytes(path: string): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.readBytes(path);
  }

  override writeBytes(path: string, data: string): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.writeBytes(path, data);
  }

  override appendLine(path: string, line: string): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.appendLine(path, line);
  }

  override readTail(path: string, bytes: number): Result<Tail, AppError> {
    return this.failureOf(path) ?? this.inner.readTail(path, bytes);
  }

  override quarantine(path: string): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.quarantine(path);
  }

  override revision(path: string): Result<string | null, AppError> {
    return this.failureOf(path) ?? this.inner.revision(path);
  }

  override copy(from: string, to: string): Result<string, AppError> {
    return this.failureOf(to) ?? this.inner.copy(from, to);
  }

  override remove(path: string): Result<string, AppError> {
    return this.failureOf(path) ?? this.inner.remove(path);
  }

  override prepare(folder: string): Result<string, AppError> {
    return this.failureOf(folder) ?? this.inner.prepare(folder);
  }
}
