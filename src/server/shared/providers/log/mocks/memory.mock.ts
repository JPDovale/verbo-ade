import type { AppError } from '../../../../../shared/kernel/error';
import type { LogEntry } from '../../../../../shared/kernel/log';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { LogProvider } from '../log.provider';

/** Um registro em memória: as linhas ficam em `entries`, com ids previsíveis (`l1`, `l2`…). */
export class MemoryMock extends LogProvider {
  readonly entries: (LogEntry & { readonly id: string })[] = [];

  override write(entry: LogEntry): Result<string, AppError> {
    const id = `l${String(this.entries.length + 1)}`;
    this.entries.push({ ...entry, id });
    return ok(id);
  }
}
