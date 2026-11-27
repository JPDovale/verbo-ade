import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { WindowProvider, type WindowState } from '../window.provider';

/**
 * Uma janela que só registra o que pediram a ela (ou falha, sem janela aberta); o diálogo de pasta
 * responde a pasta dada (`null`: a pessoa cancelou).
 */
export class RecordedMock extends WindowProvider {
  readonly calls: string[] = [];

  constructor(
    private maximized = false,
    private readonly open = true,
    private readonly folder: string | null = null,
  ) {
    super();
  }

  private answer(call: string): Result<WindowState, AppError> {
    if (!this.open) return fail({ code: 'no-window', message: 'Não há janela aberta.' });
    this.calls.push(call);
    return ok({ maximized: this.maximized });
  }

  override minimize(): Result<WindowState, AppError> {
    return this.answer('minimize');
  }

  override toggleMaximize(): Result<WindowState, AppError> {
    this.maximized = this.open ? !this.maximized : this.maximized;
    return this.answer('toggleMaximize');
  }

  override close(): Result<WindowState, AppError> {
    return this.answer('close');
  }

  override state(): Result<WindowState, AppError> {
    return this.answer('state');
  }

  override chooseFolder(title: string): Promise<Result<string | null, AppError>> {
    if (!this.open)
      return Promise.resolve(fail({ code: 'no-window', message: 'Não há janela aberta.' }));
    this.calls.push(`folder:${title}`);
    return Promise.resolve(ok(this.folder));
  }
}
