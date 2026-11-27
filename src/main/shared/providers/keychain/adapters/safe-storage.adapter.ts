import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { KeychainProvider } from '../keychain.provider';

/** A parte do `safeStorage` do Electron que o adapter usa (criptografia do chaveiro do sistema). */
export interface Cipher {
  isEncryptionAvailable(): boolean;
  encryptString(value: string): Buffer;
  decryptString(encrypted: Buffer): string;
}

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Cada segredo num arquivo `<nome>.bin` da pasta, criptografado pelo `safeStorage`. */
export class SafeStorageAdapter extends KeychainProvider {
  constructor(
    private readonly cipher: Cipher,
    private readonly folder: string,
  ) {
    super();
  }

  private fileOf(name: string): Result<string, AppError> {
    if (!NAME.test(name))
      return fail({
        code: 'invalid-name',
        message: `"${name}" não é um nome de segredo (kebab-case).`,
      });
    return ok(join(this.folder, `${name}.bin`));
  }

  override save(name: string, value: string): Result<string, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    if (!this.cipher.isEncryptionAvailable())
      return fail({
        code: 'encryption-unavailable',
        message: 'O sistema não oferece um chaveiro para criptografar a chave: ela não foi salva.',
      });
    mkdirSync(this.folder, { recursive: true });
    writeFileSync(file.value, this.cipher.encryptString(value), { mode: 0o600 });
    return ok(name);
  }

  override read(name: string): Result<string, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    if (!existsSync(file.value))
      return fail({ code: 'not-found', message: `Não há segredo "${name}".` });
    return ok(this.cipher.decryptString(readFileSync(file.value)));
  }

  override remove(name: string): Result<string, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    rmSync(file.value, { force: true });
    return ok(name);
  }
}
