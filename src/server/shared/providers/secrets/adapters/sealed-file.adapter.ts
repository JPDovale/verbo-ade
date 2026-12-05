import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import {
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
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

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Grava os bytes num temporário novo ao lado do arquivo, só do dono e forçado ao disco. */
function staged(file: string, data: Buffer): string {
  const temporary = `${file}.${randomUUID()}.tmp`;
  writeFileSync(temporary, data, { flag: 'wx', mode: 0o600, flush: true });
  return temporary;
}

/** Troca o arquivo inteiro de uma vez (renomeando o temporário por cima): nunca fica a metade. */
function replace(file: string, data: Buffer): void {
  const temporary = staged(file, data);
  try {
    renameSync(temporary, file);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/**
 * Cria o arquivo só se ele não existe, já inteiro (o temporário ligado com o nome final). Quem
 * perde a corrida para outro processo fica com `false`, e o arquivo é o do outro.
 */
function create(file: string, data: Buffer): Result<boolean, AppError> {
  const temporary = staged(file, data);
  try {
    linkSync(temporary, file);
    return ok(true);
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'EEXIST') return ok(false);
    return fail({ code: 'vault-failed', message: `${file}: ${reason(error)}` });
  } finally {
    rmSync(temporary, { force: true });
  }
}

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

  /**
   * A chave do cofre: a do arquivo, ou uma nova (gravada só para o dono) na primeira vez. Dois
   * processos criando ao mesmo tempo ficam com a mesma: o que perde a corrida lê a do outro.
   */
  private key(): Result<Buffer, AppError> {
    try {
      if (!existsSync(this.keyFile)) {
        mkdirSync(dirname(this.keyFile), { recursive: true, mode: 0o700 });
        const key = randomBytes(KEY_BYTES);
        const created = create(this.keyFile, key);
        if (!created.ok) return created;
        if (created.value) return ok(key);
      }
      const key = readFileSync(this.keyFile);
      return key.length === KEY_BYTES
        ? ok(key)
        : fail({ code: 'invalid-key', message: `A chave do cofre (${this.keyFile}) não serve.` });
    } catch (error) {
      return fail({ code: 'vault-failed', message: `${this.keyFile}: ${reason(error)}` });
    }
  }

  override save(name: string, value: string): Result<string, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    const key = this.key();
    if (!key.ok) return key;
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv(ALGORITHM, key.value, iv);
    const sealed = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
    try {
      mkdirSync(this.folder, { recursive: true, mode: 0o700 });
      replace(file.value, Buffer.concat([MAGIC, iv, cipher.getAuthTag(), sealed]));
      return ok(name);
    } catch (error) {
      return fail({ code: 'vault-failed', message: `${file.value}: ${reason(error)}` });
    }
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
