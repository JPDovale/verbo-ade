import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { bindingsFileSchema } from '../../../../shared/schemas/connection.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Qual conta cada agente usa nesta máquina, na pasta privada. */
const FILE = 'bindings.yaml';

export type Bindings = Readonly<Record<string, string>>;

/** `bindings.yaml`: agente → conta (sem arquivo, nenhuma ligação). */
export class BindingsRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<Bindings, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok({}) : data;
    const file = bindingsFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-bindings', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data.agents);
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
    const written = this.documents.writeData(FILE, { version: 1, agents });
    return written.ok ? ok(agents) : written;
  }
}
