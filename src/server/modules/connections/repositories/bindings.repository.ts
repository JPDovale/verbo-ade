import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { bindingsFileStored } from '../../../../shared/schemas/connection.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Qual conta cada agente usa nesta máquina, na pasta privada. */
const FILE = 'bindings.yaml';

export type Bindings = Readonly<Record<string, string>>;

/**
 * `bindings.yaml`: agente → conta (sem arquivo, nenhuma ligação). Cada gravação deixa a mesma cópia
 * em `bindings.yaml.bak`, lida quando o principal não vale.
 */
export class BindingsRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<Bindings, AppError> {
    const file = bindingsFileStored.load(
      (path) => this.documents.readData(path),
      FILE,
      'invalid-bindings',
      true,
    );
    if (!file.ok) return file.error.code === 'not-found' ? ok({}) : file;
    return ok(file.value.agents);
  }

  /** Liga o agente à conta, ou desfaz a ligação (`null`). */
  bind(agent: string, connection: string | null): Result<Bindings, AppError> {
    const current = this.all();
    if (!current.ok) return current;
    const others = Object.entries(current.value).filter(([name]) => name !== agent);
    return this.save(
      Object.fromEntries(connection === null ? others : [...others, [agent, connection]]),
    );
  }

  /** Desfaz toda ligação com a conta (quando ela é removida). */
  release(connection: string): Result<Bindings, AppError> {
    const current = this.all();
    if (!current.ok) return current;
    return this.save(
      Object.fromEntries(Object.entries(current.value).filter(([, id]) => id !== connection)),
    );
  }

  private save(agents: Bindings): Result<Bindings, AppError> {
    const written = this.documents.writeData(FILE, { version: 1, agents }, true);
    return written.ok ? ok(agents) : written;
  }
}
