import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { hostContract } from '../../../../shared/contracts/host.contract';
import type { ServerInfo } from '../../../../shared/schemas/wire.schema';
import type { LauncherProvider } from '../../../shared/providers/launcher/launcher.provider';
import type { LinkProvider } from '../../../shared/providers/link/link.provider';
import type { ProfilesRepository } from '../repositories/profiles.repository';

/** O retorno de `host:restart`. */
function restarting(value: unknown): boolean {
  return (
    typeof value === 'object' &&
    value !== null &&
    'restarting' in value &&
    value.restarting === true
  );
}

/**
 * Conecta ao servidor ativo. O desta máquina, se não responde, é subido: pelo serviço do sistema
 * (instalado na primeira vez, para ele subir sozinho no boot) ou, sem serviço, solto. Rodando um
 * código mais velho que o desta interface (o app foi atualizado), ele é reiniciado, desde que
 * nenhum turno esteja rodando.
 */
export class ConnectService {
  constructor(
    private readonly profiles: ProfilesRepository,
    private readonly link: LinkProvider,
    private readonly launcher: LauncherProvider,
  ) {}

  execute(): Promise<Result<ServerInfo, AppError>> {
    const file = this.profiles.all();
    if (!file.ok) return Promise.resolve(file);
    const active = file.value.servers.find((server) => server.id === file.value.active);
    if (!active)
      return Promise.resolve(fail({ code: 'not-found', message: 'O servidor ativo não existe.' }));
    const token = this.profiles.token(active.id);
    if (!token.ok) return Promise.resolve(token);
    if (active.address !== null)
      return this.link.connect({ address: active.address, token: token.value });
    return this.local();
  }

  private async local(): Promise<Result<ServerInfo, AppError>> {
    const first = await this.link.connect({ address: null, token: null });
    if (first.ok) return this.upgrade(first.value);
    if (first.error.code !== 'server-offline') return first;
    const installed = await this.launcher.install();
    if (!installed.ok) this.launcher.start();
    // A conexão volta sozinha quando o servidor sobe: a chamada espera por ela.
    const status = await this.link.call(hostContract.status.channel, {});
    if (!status.ok) return status;
    const link = this.link.status();
    if (!link.ok) return link;
    return link.value.server
      ? this.upgrade(link.value.server)
      : fail({ code: 'server-offline', message: 'O servidor desta máquina não subiu.' });
  }

  private async upgrade(server: ServerInfo): Promise<Result<ServerInfo, AppError>> {
    const build = this.launcher.build();
    if (!build.ok || build.value === server.build) return ok(server);
    const restart = await this.link.call(hostContract.restart.channel, {});
    if (!restart.ok || !restarting(restart.value)) return ok(server);
    return this.link.connect({ address: null, token: null });
  }
}
