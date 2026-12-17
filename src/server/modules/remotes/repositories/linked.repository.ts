import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import {
  type Remote,
  type RemotesFile,
  remotesFileStored,
} from '../../../../shared/schemas/remote.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na pasta privada: as máquinas remotas que a pessoa ligou (os endereços são dela, desta máquina). */
const FILE = 'remotes.yaml';

/**
 * `remotes.yaml`: as máquinas remotas ligadas a esta interface, na ordem em que foram ligadas (sem o
 * arquivo, nenhuma). Um arquivo que não vale volta como erro (`invalid-remotes`, ou o do YAML): a
 * lista não é dada por vazia, para uma gravação não passar por cima do que a pessoa tinha.
 */
export class LinkedRepository {
  constructor(private readonly documents: DocumentsProvider) {}

  all(): Result<readonly Remote[], AppError> {
    const file = remotesFileStored.load(
      (path) => this.documents.readData(path),
      FILE,
      'invalid-remotes',
    );
    if (!file.ok) return file.error.code === 'not-found' ? ok([]) : file;
    return ok(file.value.remotes);
  }

  /** Grava a lista inteira, cada máquina sempre com os campos na mesma ordem. */
  write(remotes: readonly Remote[]): Result<readonly Remote[], AppError> {
    const file: RemotesFile = {
      version: 1,
      remotes: remotes.map(({ id, name, host, user, port }) => ({ id, name, host, user, port })),
    };
    const written = this.documents.writeData(FILE, file);
    return written.ok ? ok(file.remotes) : written;
  }
}
