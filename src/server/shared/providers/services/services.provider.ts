import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { Command } from '../../../../shared/schemas/host.schema';

/**
 * O serviço do sistema que sobe o servidor sozinho: `systemd --user` no Linux, um LaunchAgent no
 * macOS e uma tarefa agendada no Windows.
 */
export abstract class ServicesProvider {
  /**
   * O código com que o servidor sai quando outro servidor já usa a pasta de configuração: o serviço
   * não o sobe de novo (subiria só para sair outra vez, em ciclo). Quem volta a subi-lo é a
   * interface, quando o outro some.
   */
  static readonly HELD_EXIT_CODE = 73;

  /** Instala (ou atualiza) o serviço com o comando e já o sobe; devolve onde ele ficou. */
  abstract install(command: Command): Result<string, AppError>;
  abstract uninstall(): Result<string, AppError>;
  abstract installed(): Result<boolean, AppError>;
  /**
   * Regrava o serviço instalado com o comando deste servidor quando ele roda o mesmo executável e o
   * resto mudou (uma versão nova trouxe outra definição): vale da próxima subida em diante, sem
   * reiniciar nada. `false` sem o que regravar: sem serviço, igual, ou de outro executável (o app em
   * desenvolvimento não toma o serviço do app instalado).
   */
  abstract refresh(command: Command): Result<boolean, AppError>;
}
