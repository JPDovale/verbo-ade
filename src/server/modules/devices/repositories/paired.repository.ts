import type { AppError } from '../../../../shared/kernel/error';
import { describeIssues } from '../../../../shared/kernel/issues';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { devicesFileSchema, type Device } from '../../../../shared/schemas/host.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';
import type { SecretsProvider } from '../../../shared/providers/secrets/secrets.provider';

/** As máquinas pareadas com este servidor, na pasta privada. */
const FILE = 'devices.json';

/** O nome no cofre do token de uma máquina. */
function tokenName(id: string): string {
  return `device-${id}`;
}

/** `devices.json`: as máquinas pareadas (sem arquivo, nenhuma), e o token de cada uma no cofre. */
export class PairedRepository {
  constructor(
    private readonly documents: DocumentsProvider,
    private readonly secrets: SecretsProvider,
  ) {}

  all(): Result<readonly Device[], AppError> {
    const data = this.documents.readData(FILE);
    if (!data.ok) return data.error.code === 'not-found' ? ok([]) : data;
    const file = devicesFileSchema.safeParse(data.value);
    if (!file.success)
      return fail({ code: 'invalid-devices', message: `${FILE}: ${describeIssues(file.error)}` });
    return ok(file.data.devices);
  }

  /** Grava a máquina (nova, ou a mesma com outros dados). */
  save(device: Device): Result<Device, AppError> {
    const current = this.all();
    if (!current.ok) return current;
    const written = this.write([...current.value.filter((item) => item.id !== device.id), device]);
    return written.ok ? ok(device) : written;
  }

  /** Guarda o token da máquina no cofre. */
  keep(id: string, token: string): Result<string, AppError> {
    return this.secrets.save(tokenName(id), token);
  }

  /** O token da máquina (`not-found` quando ela não tem um). */
  token(id: string): Result<string, AppError> {
    return this.secrets.read(tokenName(id));
  }

  /** Tira a máquina e o token dela; `not-found` quando ela não está pareada. */
  remove(id: string): Result<string, AppError> {
    const current = this.all();
    if (!current.ok) return current;
    if (!current.value.some((item) => item.id === id))
      return fail({ code: 'not-found', message: `Nenhuma máquina pareada com o id "${id}".` });
    const written = this.write(current.value.filter((item) => item.id !== id));
    if (!written.ok) return written;
    const forgotten = this.secrets.remove(tokenName(id));
    return forgotten.ok ? ok(id) : forgotten;
  }

  private write(devices: readonly Device[]): Result<string, AppError> {
    return this.documents.writeData(FILE, { version: 1, devices });
  }
}
