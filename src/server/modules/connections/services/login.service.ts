import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { LoginsRepository } from '../repositories/logins.repository';
import type { AccountService } from './account.service';
import type { RuntimeService } from './runtime.service';

/** O que dizer de uma conta cujo harness a montagem não registrou. */
function unregistered(provider: string): string {
  return `Nenhum harness registrado tem o id ${provider}.`;
}

/** O login que começou: a página do provedor e, num login por dispositivo, o código de uso único. */
interface Started {
  readonly id: string;
  readonly url: string;
  readonly needsCode: boolean;
  readonly userCode?: string;
}

/** O servidor desta montagem: `headless`, sem interface nesta máquina (quem o usa é sempre outra). */
interface ServerPort {
  readonly headless: boolean;
}

/**
 * Começa o login por assinatura de uma conta no CLI do provedor: devolve a página de login dele (e o
 * código de uso único, quando o CLI mostra um). Por dispositivo quando a interface que pede é de outra
 * máquina (`remote`) ou o servidor não tem interface: o navegador dela não alcança o `localhost` daqui.
 */
export class LoginService {
  constructor(
    private readonly accounts: AccountService,
    private readonly runtimes: RuntimeService,
    private readonly logins: LoginsRepository,
    private readonly server: ServerPort,
  ) {}

  async execute(id: string, remote: boolean): Promise<Result<Started, AppError>> {
    const account = this.accounts.execute(id);
    if (!account.ok) return account;
    const { provider } = account.value.connection;
    const harness = this.runtimes.execute(provider);
    if (!harness) return fail({ code: 'unknown-harness', message: unregistered(provider) });
    const flow = await harness.login(account.value.environment, remote || this.server.headless);
    if (!flow.ok) return flow;
    this.logins.save(id, flow.value);
    const { url, needsCode, userCode } = flow.value;
    return ok({ id, url, needsCode, ...(userCode === undefined ? {} : { userCode }) });
  }
}
