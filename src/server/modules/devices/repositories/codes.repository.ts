import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { codesFileSchema, type Code } from '../../../../shared/schemas/host.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/**
 * Os códigos de pareamento ainda não usados, na pasta privada: em arquivo, e não na memória, porque
 * a linha de comando (`server.js pair`, numa VM sem interface) cria códigos para o servidor que já
 * está rodando.
 */
const FILE = 'pairings.json';

/** `pairings.json`: os códigos de pareamento (sem arquivo, nenhum). */
export class CodesRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<readonly Code[], AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok([]) : data;
    const file = codesFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-pairings', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data.codes);
  }

  /** Troca a lista inteira (a nova com os vencidos já de fora). */
  replace(codes: readonly Code[]): Result<readonly Code[], AppError> {
    const written = this.documents.writeData(FILE, { version: 1, codes });
    return written.ok ? ok(codes) : written;
  }
}
