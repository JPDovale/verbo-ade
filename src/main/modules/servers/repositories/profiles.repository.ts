import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { serversFileSchema, type ServersFile } from '../../../../shared/schemas/host.schema';
import type { StoreProvider } from '../../../shared/providers/store/store.provider';
import type { KeychainProvider } from '../../../shared/providers/keychain/keychain.provider';

/** Os servidores que esta interface conhece, na pasta de dados do app. */
const FILE = 'servers.json';

/** O id do servidor desta máquina, que sempre existe. */
const LOCAL = 'local';

const INITIAL: ServersFile = {
  version: 1,
  active: LOCAL,
  servers: [{ id: LOCAL, name: 'Esta máquina', address: null }],
};

/** O nome no chaveiro do token de um servidor remoto. */
function tokenName(id: string): string {
  return `server-${id.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')}`;
}

/**
 * `servers.json`: o servidor desta máquina e os remotos pareados, e qual está ativo (sem arquivo,
 * só o desta máquina). O token de cada remoto fica no chaveiro do sistema, nunca no arquivo.
 */
export class ProfilesRepository {
  constructor(
    private readonly store: StoreProvider,
    private readonly keychain: KeychainProvider,
  ) {}

  all(): Result<ServersFile, AppError> {
    const data = this.store.read(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok(INITIAL) : data;
    const file = serversFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-servers', message: `${FILE}: ${describeIssues(file.error)}` });
    const local = file.data.servers.some((server) => server.id === LOCAL);
    return ok(
      local ? file.data : { ...file.data, servers: [...INITIAL.servers, ...file.data.servers] },
    );
  }

  save(file: ServersFile): Result<ServersFile, AppError> {
    const written = this.store.write(FILE, file);
    return written.ok ? ok(file) : written;
  }

  /** O token do servidor (nenhum para o desta máquina, ou quando não há um guardado). */
  token(id: string): Result<string | null, AppError> {
    if (id === LOCAL) return ok(null);
    const token = this.keychain.read(tokenName(id));
    if (token.ok) return token;
    return token.error.code === 'not-found' ? ok(null) : token;
  }

  keep(id: string, token: string): Result<string, AppError> {
    return this.keychain.save(tokenName(id), token);
  }

  forget(id: string): Result<string, AppError> {
    return this.keychain.remove(tokenName(id));
  }
}
