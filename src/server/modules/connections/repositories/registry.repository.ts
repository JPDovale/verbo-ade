import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  connectionsFileStored,
  type Connection,
} from '../../../../shared/schemas/connection.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** As contas desta máquina, na pasta privada. */
const FILE = 'connections.yaml';

/**
 * `connections.yaml`: a lista de contas, validada (sem arquivo, nenhuma conta). Cada gravação deixa
 * a mesma cópia em `connections.yaml.bak`, lida quando o principal não vale.
 */
export class RegistryRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  list(): Result<readonly Connection[], AppError> {
    const file = connectionsFileStored.load(
      (path) => this.documents.readData(path),
      FILE,
      'invalid-connections',
      true,
    );
    if (!file.ok) return file.error.code === 'not-found' ? ok([]) : file;
    return ok(file.value.connections);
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
    const written = this.documents.writeData(FILE, { version: 1, connections }, true);
    return written.ok ? ok(changed) : written;
  }
}
