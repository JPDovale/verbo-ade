import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { sandboxesFileSchema, type SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na pasta privada: os sandboxes desta máquina (os caminhos e as portas são dela). */
const FILE = 'sandboxes.yaml';

/** O `sandboxes.yaml` da pasta privada, já validado. */
export class RecordsRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<readonly SandboxRecord[], AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok([]) : data;
    const file = sandboxesFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-sandboxes', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data.sandboxes);
  }

  get(id: string): Result<SandboxRecord, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    const found = all.value.find((record) => record.id === id);
    return found === undefined
      ? fail({ code: 'not-found', message: `O sandbox ${id} não existe.` })
      : ok(found);
  }

  /** Grava o sandbox (no lugar do de mesmo id, ou no fim). */
  put(record: SandboxRecord): Result<SandboxRecord, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    const known = all.value.some((other) => other.id === record.id);
    const sandboxes = known
      ? all.value.map((other) => (other.id === record.id ? record : other))
      : [...all.value, record];
    const written = this.documents.writeData(FILE, { version: 1, sandboxes });
    return written.ok ? ok(record) : written;
  }

  remove(id: string): Result<string, AppError> {
    const all = this.all();
    if (!all.ok) return all;
    const sandboxes = all.value.filter((record) => record.id !== id);
    const written = this.documents.writeData(FILE, { version: 1, sandboxes });
    return written.ok ? ok(id) : written;
  }
}
