import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  connectionsFileSchema,
  type Connection,
} from '../../../../shared/schemas/connection.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** As contas desta máquina, na pasta privada. */
const FILE = 'connections.yaml';

/** `connections.yaml`: a lista de contas, validada (sem arquivo, nenhuma conta). */
export class RegistryRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  list(): Result<readonly Connection[], AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok([]) : data;
    const file = connectionsFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({
        code: 'invalid-connections',
        message: `${FILE}: ${describeIssues(file.error)}`,
      });
    return ok(file.data.connections);
  }

  find(id: string): Result<Connection, AppError> {
    const connections = this.list();
    if (!connections.ok) return connections;
    const found = connections.value.find((connection) => connection.id === id);
    return found ? ok(found) : fail({ code: 'not-found', message: `Não há conta "${id}".` });
  }

  add(connection: Connection): Result<Connection, AppError> {
    const connections = this.list();
    if (!connections.ok) return connections;
    if (connections.value.some((item) => item.id === connection.id))
      return fail({ code: 'already-exists', message: `Já existe uma conta "${connection.id}".` });
    return this.save([...connections.value, connection], connection);
  }

  /** Troca o nome da conta (o e-mail dela, quando o provedor o diz). */
  relabel(id: string, label: string): Result<Connection, AppError> {
    const found = this.find(id);
    if (!found.ok) return found;
    const connections = this.list();
    if (!connections.ok) return connections;
    const renamed = { ...found.value, label };
    return this.save(
      connections.value.map((item) => (item.id === id ? renamed : item)),
      renamed,
    );
  }

  remove(id: string): Result<Connection, AppError> {
    const found = this.find(id);
    if (!found.ok) return found;
    const connections = this.list();
    if (!connections.ok) return connections;
    return this.save(
      connections.value.filter((item) => item.id !== id),
      found.value,
    );
  }

  private save(
    connections: readonly Connection[],
    changed: Connection,
  ): Result<Connection, AppError> {
    const written = this.documents.writeData(FILE, { version: 1, connections });
    return written.ok ? ok(changed) : written;
  }
}
