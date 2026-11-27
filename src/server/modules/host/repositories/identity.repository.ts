import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import {
  hostFileSchema,
  type HostFile,
  type Network,
} from '../../../../shared/schemas/host.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { LifecycleProvider } from '../../../shared/providers/lifecycle/lifecycle.provider';

/** Quem é este servidor e como ele aparece na rede, na pasta privada. */
const FILE = 'server.json';

/** A porta padrão do acesso pela rede. */
const PORT = 7420;

/**
 * `server.json`: criado na primeira vez, com um id novo, o nome da máquina e o acesso pela rede
 * desligado (escutando, quando ligado, só nesta máquina até alguém escolher outro endereço).
 */
export class IdentityRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly clock: ClockProvider,
    private readonly lifecycle: LifecycleProvider,
  ) {}

  current(): Result<HostFile, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? this.create() : data;
    const file = hostFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-server', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data);
  }

  /** Grava o novo acesso pela rede. */
  network(network: Network): Result<HostFile, AppError> {
    const current = this.current();
    if (!current.ok) return current;
    return this.write({ ...current.value, network });
  }

  /** Grava (ou tira, com `null`) o TLS do acesso pela rede. */
  tls(tls: HostFile['tls']): Result<HostFile, AppError> {
    const current = this.current();
    if (!current.ok) return current;
    return this.write({ ...current.value, tls });
  }

  private create(): Result<HostFile, AppError> {
    const id = this.clock.token();
    if (!id.ok) return id;
    const identity = this.lifecycle.identity();
    if (!identity.ok) return identity;
    return this.write({
      version: 1,
      id: id.value,
      name: identity.value.hostname.slice(0, 80) || 'verbo',
      network: { enabled: false, host: '127.0.0.1', port: PORT },
      tls: null,
    });
  }

  private write(file: HostFile): Result<HostFile, AppError> {
    const written = this.documents.writeData(FILE, file);
    return written.ok ? ok(file) : written;
  }
}
