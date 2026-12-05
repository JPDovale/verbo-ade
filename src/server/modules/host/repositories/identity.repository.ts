import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { type HostFile, hostFileStored } from '../../../../shared/schemas/host.schema';
import type { ClockProvider } from '../../../shared/providers/clock/clock.provider';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { LifecycleProvider } from '../../../shared/providers/lifecycle/lifecycle.provider';

/** Quem é este servidor, na pasta privada. */
const FILE = 'server.json';

/** `server.json`: criado na primeira vez, com um id novo e o nome da máquina. */
export class IdentityRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly clock: ClockProvider,
    private readonly lifecycle: LifecycleProvider,
  ) {}

  current(): Result<HostFile, AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? this.create() : data;
    const file = hostFileStored.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-server', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data);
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
    });
  }

  private write(file: HostFile): Result<HostFile, AppError> {
    const written = this.documents.writeData(FILE, file);
    return written.ok ? ok(file) : written;
  }
}
