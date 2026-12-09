import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import type {
  Bounds,
  BrowserCommand,
  BrowserReply,
  BrowserState,
  Destination,
  TabId,
} from '../../../../../shared/schemas/browser.schema';
import { BrowserProvider } from '../browser.provider';

/**
 * Um navegador que anota o que pediram a ele e responde o estado dado (ou o erro dado); um pedido
 * de agente recebe a resposta dada, ou o erro.
 */
export class ScriptedMock extends BrowserProvider {
  readonly calls: unknown[][] = [];
  readonly commands: BrowserCommand[] = [];

  constructor(
    private readonly current: BrowserState,
    private readonly reply: Result<BrowserReply, AppError> = ok({ text: 'feito' }),
    private readonly error?: AppError,
  ) {
    super();
  }

  private answer(call: unknown[]): Result<BrowserState, AppError> {
    this.calls.push(call);
    return this.error ? fail(this.error) : ok(this.current);
  }

  override state(): Result<BrowserState, AppError> {
    return this.answer(['state']);
  }

  override open(url?: string): Result<BrowserState, AppError> {
    return this.answer(['open', url]);
  }

  override select(tab: TabId): Result<BrowserState, AppError> {
    return this.answer(['select', tab]);
  }

  override close(tab: TabId): Result<BrowserState, AppError> {
    return this.answer(['close', tab]);
  }

  override go(tab: TabId, to: Destination): Result<BrowserState, AppError> {
    return this.answer(['go', tab, to]);
  }

  override place(bounds: Bounds | null, tab: TabId | null): Result<BrowserState, AppError> {
    return this.answer(['place', bounds, tab]);
  }

  override perform(command: BrowserCommand): Promise<Result<BrowserReply, AppError>> {
    this.commands.push(command);
    return Promise.resolve(this.reply);
  }

  /** Quem ouve as mudanças, e como fazer uma acontecer (como faria o app de verdade). */
  private readonly listeners: (() => void)[] = [];

  override watch(listener: () => void): Result<boolean, AppError> {
    this.listeners.push(listener);
    return ok(true);
  }

  change(): void {
    this.listeners.forEach((listener) => listener());
  }
}
