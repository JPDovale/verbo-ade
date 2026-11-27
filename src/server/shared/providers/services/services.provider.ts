import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Command } from '../../../../shared/schemas/host.schema';

/**
 * O serviço do sistema que sobe o servidor sozinho: `systemd --user` no Linux, um LaunchAgent no
 * macOS e uma tarefa agendada no Windows.
 */
export abstract class ServicesProvider {
  /** Instala (ou atualiza) o serviço com o comando e já o sobe; devolve onde ele ficou. */
  abstract install(command: Command): Result<string, AppError>;
  abstract uninstall(): Result<string, AppError>;
  abstract installed(): Result<boolean, AppError>;
}
