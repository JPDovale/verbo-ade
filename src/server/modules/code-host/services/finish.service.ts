import { codeHostEvents } from '../../../../shared/contracts/code-host.contract';
import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { CodeHostStatus } from '../../../../shared/schemas/code-host.schema';
import type { CodeHostProvider } from '../../../shared/providers/code-host/code-host.provider';
import type { TransportProvider } from '../../../shared/providers/transport/transport.provider';
import type { AccountsRepository } from '../repositories/accounts.repository';
import type { FlowsRepository } from '../repositories/flows.repository';

/**
 * Espera o login da conta terminar e pergunta à hospedagem quem entrou: a conta fica registrada com
 * o login de lá, e os clientes são avisados (`code-host:changed`). Um login que não termina bem (ou que não diz quem entrou) não deixa nada de uma
 * conta nova; uma que já existia continua como estava.
 */
export class FinishService {
  constructor(
    private readonly flows: FlowsRepository,
    private readonly host: CodeHostProvider,
    private readonly accounts: AccountsRepository,
    private readonly transport: TransportProvider,
  ) {}

  async execute(id: string): Promise<Result<CodeHostStatus, AppError>> {
    const flow = this.flows.find(id);
    if (!flow)
      return fail({
        code: 'no-login',
        message: `Nenhum login do ${this.host.descriptor.label} em andamento nesta conta.`,
      });
    const done = await flow.done;
    this.flows.forget(id, flow);
    if (!done.ok) return this.dropped(id, done.error);
    const home = this.accounts.home(id);
    if (!home.ok) return home;
    const login = await this.host.whoami(home.value);
    if (!login.ok) return this.dropped(id, login.error);
    if (login.value === null) {
      this.forgetNew(id);
      return ok({
        id,
        signedIn: false,
        login: null,
        detail: `O ${this.host.descriptor.label} não confirmou o login.`,
      });
    }
    const saved = this.accounts.put({ id, login: login.value });
    if (!saved.ok) return saved;
    this.transport.publish(codeHostEvents.changed, {});
    return ok({ id, signedIn: true, login: login.value, detail: `Conectado como ${login.value}.` });
  }

  /** O login não deu certo: some o que for de uma conta nova, e o erro volta. */
  private dropped(id: string, error: AppError): Result<CodeHostStatus, AppError> {
    this.forgetNew(id);
    return fail(error);
  }

  /** Apaga a pasta da conta, se ela é nova (nunca registrada). */
  private forgetNew(id: string): void {
    const known = this.accounts.find(id);
    if (known.ok && known.value === null) this.accounts.discard(id);
  }
}
