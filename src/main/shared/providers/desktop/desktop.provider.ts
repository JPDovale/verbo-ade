import type { AppError } from '../../../../shared/kernel/error';
import type { Result } from '../../../../shared/kernel/result';

/**
 * O lugar do app no sistema: o atalho no menu de aplicativos, com o ícone que a barra de tarefas (ou
 * a dock) mostra para a janela.
 */
export abstract class DesktopProvider {
  /** Cria ou conserta o atalho; `false` onde não há o que fazer (o instalador já o criou). */
  abstract register(): Result<boolean, AppError>;
}
