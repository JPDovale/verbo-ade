import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { SecretsProvider } from '../secrets.provider';

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** O cabeçalho de um arquivo selado: o formato muda, o cabeçalho também. */
const MAGIC = Buffer.from('VRB1');

/**
 * Cada segredo num arquivo `<nome>.sec` da pasta, selado com AES-256-GCM. A chave fica num arquivo
 * só do dono (0600), criado na primeira vez: o servidor sobe no boot, antes de qualquer login, e
 * roda em máquinas sem chaveiro (uma VM), então não depende do chaveiro do sistema. Um arquivo
 * adulterado (ou de outra chave) é recusado, nunca lido pela metade.
 */
export class SealedFileAdapter extends SecretsProvider {
  constructor(
    private readonly folder: string,
    private readonly keyFile: string,
  ) {
    super();
  }

  private fileOf(name: string): Result<string, AppError> {
    if (!NAME.test(name))
      return fail({
        code: 'invalid-name',
        message: `"${name}" não é um nome de segredo (kebab-case).`,
      });
    return ok(join(this.folder, `${name}.sec`));
  }

  /** A chave do cofre: a do arquivo, ou uma nova (gravada só para o dono) na primeira vez. */
  private key(): Result<Buffer, AppError> {
    if (existsSync(this.keyFile)) {
      const key = readFileSync(this.keyFile);
      return key.length === KEY_BYTES
        ? ok(key)
        : fail({ code: 'invalid-key', message: `A chave do cofre (${this.keyFile}) não serve.` });
    }
    const key = randomBytes(KEY_BYTES);
    mkdirSync(dirname(this.keyFile), { recursive: true, mode: 0o700 });
    writeFileSync(this.keyFile, key, { mode: 0o600, flag: 'wx' });
    return ok(key);
  }

  override save(name: string, value: string): Result<string, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    const key = this.key();
    if (!key.ok) return key;
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key.value, iv);
    const sealed = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    mkdirSync(this.folder, { recursive: true, mode: 0o700 });
    writeFileSync(file.value, Buffer.concat([MAGIC, iv, cipher.getAuthTag(), sealed]), {
      mode: 0o600,
    });
    return ok(name);
  }

  override read(name: string): Result<string, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    if (!existsSync(file.value))
      return fail({ code: 'not-found', message: `Não há segredo "${name}".` });
    const key = this.key();
    if (!key.ok) return key;
    return this.open(name, key.value, readFileSync(file.value));
  }

  private open(name: string, key: Buffer, data: Buffer): Result<string, AppError> {
    const broken = fail({
      code: 'unreadable-secret',
      message: `O segredo "${name}" não abre com a chave do cofre.`,
    });
    const header = MAGIC.length + IV_BYTES + TAG_BYTES;
    if (data.length < header || !data.subarray(0, MAGIC.length).equals(MAGIC)) return broken;
    const iv = data.subarray(MAGIC.length, MAGIC.length + IV_BYTES);
    const tag = data.subarray(MAGIC.length + IV_BYTES, header);
    const decipher = createDecipheriv(ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    try {
      return ok(
        Buffer.concat([decipher.update(data.subarray(header)), decipher.final()]).toString('utf8'),
      );
    } catch {
      return broken;
    }
  }

  override remove(name: string): Result<string, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    rmSync(file.value, { force: true });
    return ok(name);
  }
}
