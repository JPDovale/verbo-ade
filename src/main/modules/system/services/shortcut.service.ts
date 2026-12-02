import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';
import type { DesktopProvider } from '../../../shared/providers/desktop/desktop.provider';

/**
 * Põe o app no menu do sistema, com o ícone dele na barra de tarefas: a montagem chama quando o app
 * abre, para o atalho acompanhar o lugar de onde o app roda.
 */
export class ShortcutService {
  constructor(private readonly desktop: DesktopProvider) {}

  execute(): Result<boolean, AppError> {
    return this.desktop.register();
  }
}
