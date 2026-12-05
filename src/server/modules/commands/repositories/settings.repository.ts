import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { verboFolderOf } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { commandQueueSchema, type CommandQueue } from '../../../../shared/schemas/command.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na `.verbo` de um projeto: a fila de comandos dos agentes. */
const FILE = 'commands.yaml';

/** O `.verbo/commands.yaml` de um projeto, pelo provider com raiz no disco. */
export class SettingsRepository {
  constructor(private readonly disk: DocumentsProvider) {}

  /** A configuração da fila; sem o arquivo (ou vazio), a padrão: nada espera. */
  read(project: string): Result<CommandQueue, AppError> {
    const data = this.disk.readData(this.pathOf(project));
    if (!data.ok) return data.error.code === 'not-found' ? ok(commandQueueSchema.parse({})) : data;
    const queue = commandQueueSchema.safeParse(data.value ?? {});
    if (queue.success) return ok(queue.data);
    return fail({
      code: 'invalid-commands',
      message: `.verbo/${FILE}: ${describeIssues(queue.error)}`,
    });
  }

  /** Grava a configuração da fila. */
  write(project: string, queue: CommandQueue): Result<CommandQueue, AppError> {
    const written = this.disk.writeData(this.pathOf(project), queue);
    return written.ok ? ok(queue) : written;
  }

  private pathOf(project: string): string {
    return `${verboFolderOf(project)}/${FILE}`;
  }
}
