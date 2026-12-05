import { sandboxesEvents } from '../../../../shared/contracts/sandboxes.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { sandboxesFileSchema, type SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { z } from 'zod';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';

/** Na pasta privada: os sandboxes desta máquina (os caminhos e as portas são dela). */
const FILE = 'sandboxes.yaml';

/** O arquivo inteiro: os sandboxes e os limites por projeto. */
type SandboxesFile = z.infer<typeof sandboxesFileSchema>;

/** O `sandboxes.yaml` da pasta privada, já validado. */
export class RecordsRepository {
  /** Com o transporte, cada gravação é avisada aos clientes (`sandboxes:changed`). */
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly transport?: TransportProvider,
  ) {}

  all(): Result<readonly SandboxRecord[], AppError> {
    const file = this.file();
    return file.ok ? ok(file.value.sandboxes) : file;
  }

  /** Quantos sandboxes do projeto podem estar no ar ao mesmo tempo (`null`: sem limite). */
  limit(project: string): Result<number | null, AppError> {
    const file = this.file();
    return file.ok ? ok(file.value.limits?.[project] ?? null) : file;
  }

  /** Os limites de todos os projetos desta máquina (a raiz → quantos no ar). */
  limits(): Result<Readonly<Record<string, number>>, AppError> {
    const file = this.file();
    return file.ok ? ok({ ...file.value.limits }) : file;
  }

  /** Grava o limite do projeto; `null` tira o limite. */
  setLimit(project: string, limit: number | null): Result<number | null, AppError> {
    const file = this.file();
    if (!file.ok) return file;
    const { [project]: _before, ...others } = file.value.limits ?? {};
    const limits = limit === null ? others : { ...others, [project]: limit };
    const written = this.write({ ...file.value, limits }, null);
    return written.ok ? ok(limit) : written;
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
    const file = this.file();
    if (!file.ok) return file;
    const all = file.value.sandboxes;
    const known = all.some((other) => other.id === record.id);
    const sandboxes = known
      ? all.map((other) => (other.id === record.id ? record : other))
      : [...all, record];
    const written = this.write({ ...file.value, sandboxes }, record.id);
    return written.ok ? ok(record) : written;
  }

  remove(id: string): Result<string, AppError> {
    const file = this.file();
    if (!file.ok) return file;
    const sandboxes = file.value.sandboxes.filter((record) => record.id !== id);
    const written = this.write({ ...file.value, sandboxes }, id);
    return written.ok ? ok(id) : written;
  }

  /** O arquivo lido e validado (sem ele, nenhum sandbox e nenhum limite). */
  private file(): Result<SandboxesFile, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok({ version: 1, sandboxes: [] }) : data;
    const file = sandboxesFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-sandboxes', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data);
  }

  /** Grava o arquivo, sem a chave dos limites quando não há nenhum, e avisa do sandbox que mudou. */
  private write({ limits, ...rest }: SandboxesFile, id: string | null): Result<true, AppError> {
    const kept = limits === undefined || Object.keys(limits).length === 0 ? {} : { limits };
    const written = this.documents.writeData(FILE, { ...rest, ...kept });
    if (!written.ok) return written;
    this.transport?.publish(sandboxesEvents.changed, { id }, id ?? '');
    return ok(true);
  }
}
