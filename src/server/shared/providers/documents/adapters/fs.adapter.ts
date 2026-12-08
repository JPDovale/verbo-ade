import { createHash, randomUUID } from 'node:crypto';
import {
  appendFileSync,
  closeSync,
  cpSync,
  existsSync,
  fstatSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync,
  readSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import {
  DocumentsProvider,
  type Entry,
  type MarkdownDocument,
  type Tail,
} from '../documents.provider';

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function failure(code: string, message: string): Result<never, AppError> {
  return fail({ code, message });
}

function reason(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  // A troca atômica falha no rename: a mensagem fala do arquivo, não do temporário que já foi apagado.
  return message.replace(/'[^']*\.[0-9a-f-]{36}\.tmp' -> /u, '');
}

/** Uma operação no disco: o erro do sistema (permissão, pasta no lugar de arquivo…) vira `io-failed`. */
function attempt<T>(path: string, work: () => T): Result<T, AppError> {
  try {
    return ok(work());
  } catch (error) {
    return failure('io-failed', `${path}: ${reason(error)}`);
  }
}

/** A pasta, dentro da raiz, dos arquivos postos de lado por não valerem. */
const QUARANTINE = 'quarantine';

/** As permissões do arquivo que existe (a troca atômica as mantém), ou as dadas para um novo. */
function modeOf(absolute: string, fresh: number | undefined): number | undefined {
  return existsSync(absolute) ? statSync(absolute).mode & 0o777 : fresh;
}

/**
 * Troca o arquivo inteiro de uma vez: grava um temporário novo ao lado (`wx`), força para o disco e
 * renomeia por cima. Quem lê vê o antigo ou o novo, nunca a metade.
 */
function replace(absolute: string, data: string | Buffer, fresh?: number): void {
  const temporary = `${absolute}.${randomUUID()}.tmp`;
  const mode = modeOf(absolute, fresh);
  try {
    writeFileSync(temporary, data, {
      flag: 'wx',
      flush: true,
      ...(mode === undefined ? {} : { mode }),
    });
    renameSync(temporary, absolute);
  } finally {
    rmSync(temporary, { force: true });
  }
}

/** O último byte do arquivo (nenhum quando ele está vazio). */
function lastByte(absolute: string): string | undefined {
  const fd = openSync(absolute, 'r');
  try {
    const { size } = fstatSync(fd);
    if (size === 0) return undefined;
    const buffer = Buffer.alloc(1);
    readSync(fd, buffer, 0, 1, size - 1);
    return buffer.toString('latin1');
  } finally {
    closeSync(fd);
  }
}

/** Os últimos `bytes` do arquivo, sem a primeira linha quando ela foi cortada pelo limite. */
function tailOf(absolute: string, bytes: number): Tail {
  const fd = openSync(absolute, 'r');
  try {
    const { size } = fstatSync(fd);
    const start = Math.max(0, size - Math.max(0, bytes));
    const buffer = Buffer.alloc(size - start);
    readSync(fd, buffer, 0, buffer.length, start);
    const text = buffer.toString('utf8');
    if (start === 0) return { text, whole: true };
    const cut = text.indexOf('\n');
    return { text: cut < 0 ? '' : text.slice(cut + 1), whole: false };
  } finally {
    closeSync(fd);
  }
}

/** Os arquivos de uma raiz no disco, com o YAML lido pela biblioteca `yaml`. */
export class FsAdapter extends DocumentsProvider {
  constructor(private readonly root: string) {
    super();
  }

  /** O caminho absoluto, ou a recusa quando ele sai da raiz (`..`, caminho absoluto). */
  private locate(path: string): Result<string, AppError> {
    const absolute = resolve(this.root, path);
    const inside = relative(this.root, absolute);
    if (isAbsolute(path) || inside.startsWith('..'))
      return failure('outside-root', `${path} está fora da pasta ${this.root}.`);
    return ok(absolute);
  }

  /** O caminho absoluto de um arquivo que existe (`not-found` quando não existe). */
  private existing(path: string): Result<string, AppError> {
    const absolute = this.locate(path);
    if (!absolute.ok) return absolute;
    if (!existsSync(absolute.value)) return failure('not-found', `${path} não existe.`);
    return absolute;
  }

  /** Grava no arquivo (criando as pastas de cima) com a escrita dada. */
  private put(path: string, write: (absolute: string) => void): Result<string, AppError> {
    const absolute = this.locate(path);
    if (!absolute.ok) return absolute;
    return attempt(path, () => {
      mkdirSync(dirname(absolute.value), { recursive: true });
      write(absolute.value);
      return path;
    });
  }

  override readText(path: string): Result<string, AppError> {
    const absolute = this.existing(path);
    if (!absolute.ok) return absolute;
    return attempt(path, () => readFileSync(absolute.value, 'utf8'));
  }

  override writeText(path: string, text: string): Result<string, AppError> {
    return this.put(path, (absolute) => replace(absolute, text));
  }

  override publish(path: string, text: string, exclusive = false): Result<string, AppError> {
    if (!exclusive) return this.put(path, (absolute) => replace(absolute, text, 0o600));
    return this.put(path, (absolute) => {
      const temporary = `${absolute}.${randomUUID()}.tmp`;
      try {
        writeFileSync(temporary, text, { flag: 'wx', mode: 0o600, flush: true });
        this.link(temporary, absolute, text);
      } finally {
        rmSync(temporary, { force: true });
      }
    });
  }

  /**
   * Publica sem trocar o que já está lá: um arquivo com o mesmo conteúdo já no lugar conta como
   * publicado; com outro, o próprio link diz por que não deu (e a `attempt` de quem chamou o pega).
   */
  private link(temporary: string, absolute: string, text: string): void {
    try {
      linkSync(temporary, absolute);
      return;
    } catch {
      // Outro chegou antes: abaixo se vê se foi com o mesmo conteúdo.
    }
    if (!existsSync(absolute) || readFileSync(absolute, 'utf8') !== text)
      linkSync(temporary, absolute);
  }

  override appendText(path: string, text: string): Result<string, AppError> {
    return this.put(path, (absolute) => appendFileSync(absolute, text));
  }

  override appendLine(path: string, line: string): Result<string, AppError> {
    return this.put(path, (absolute) => {
      const last = existsSync(absolute) ? lastByte(absolute) : undefined;
      const closing = last === undefined || last === '\n' ? '' : '\n';
      appendFileSync(absolute, `${closing}${line}\n`);
    });
  }

  override readTail(path: string, bytes: number): Result<Tail, AppError> {
    const absolute = this.existing(path);
    if (!absolute.ok) return absolute;
    return attempt(path, () => tailOf(absolute.value, bytes));
  }

  override quarantine(path: string): Result<string, AppError> {
    const absolute = this.existing(path);
    if (!absolute.ok) return absolute;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const moved = `${QUARANTINE}/${path}.${stamp}`;
    const target = this.locate(moved);
    if (!target.ok) return target;
    return attempt(path, () => {
      mkdirSync(dirname(target.value), { recursive: true });
      renameSync(absolute.value, target.value);
      return moved;
    });
  }

  override revision(path: string): Result<string | null, AppError> {
    const absolute = this.locate(path);
    if (!absolute.ok) return absolute;
    if (!existsSync(absolute.value)) return ok(null);
    return attempt(path, () =>
      createHash('sha256').update(readFileSync(absolute.value)).digest('hex').slice(0, 16),
    );
  }

  override readBytes(path: string): Result<string, AppError> {
    const absolute = this.existing(path);
    if (!absolute.ok) return absolute;
    return attempt(path, () => readFileSync(absolute.value).toString('base64'));
  }

  override writeBytes(path: string, data: string): Result<string, AppError> {
    return this.put(path, (absolute) => replace(absolute, Buffer.from(data, 'base64')));
  }

  override list(folder: string): Result<readonly Entry[], AppError> {
    const absolute = this.locate(folder);
    if (!absolute.ok) return absolute;
    if (!existsSync(absolute.value)) return ok([]);
    return attempt(folder, () =>
      readdirSync(absolute.value, { withFileTypes: true })
        .map((entry): Entry => ({
          name: entry.name,
          kind: entry.isDirectory() ? 'folder' : 'file',
        }))
        .toSorted((a, b) => a.name.localeCompare(b.name)),
    );
  }

  override readData(path: string): Result<unknown, AppError> {
    const text = this.readText(path);
    if (!text.ok) return text;
    try {
      return ok(extname(path) === '.json' ? JSON.parse(text.value) : parse(text.value));
    } catch (error) {
      return failure(
        'invalid-format',
        `${path} não é um ${extname(path).slice(1)} válido: ${reason(error)}`,
      );
    }
  }

  override writeData(path: string, data: unknown, backup = false): Result<string, AppError> {
    const text = extname(path) === '.json' ? `${JSON.stringify(data, null, 2)}\n` : stringify(data);
    return this.writeKept(path, text, backup);
  }

  /** Grava o texto e, com `backup`, a mesma cópia em `<arquivo>.bak` (a última boa que o app gravou). */
  private writeKept(path: string, text: string, backup: boolean): Result<string, AppError> {
    const written = this.writeText(path, text);
    if (!written.ok || !backup) return written;
    const copy = this.writeText(`${path}.bak`, text);
    return copy.ok ? written : copy;
  }

  override readMarkdown(path: string): Result<MarkdownDocument, AppError> {
    const text = this.readText(path);
    if (!text.ok) return text;
    const match = FRONTMATTER.exec(text.value);
    if (!match) return failure('invalid-format', `${path} não começa com um frontmatter (---).`);
    try {
      return ok({ data: parse(match[1] ?? ''), body: (match[2] ?? '').replace(/^\r?\n/, '') });
    } catch (error) {
      return failure(
        'invalid-format',
        `O frontmatter de ${path} não é YAML válido: ${reason(error)}`,
      );
    }
  }

  override writeMarkdown(
    path: string,
    document: MarkdownDocument,
    backup = false,
  ): Result<string, AppError> {
    const text = `---\n${stringify(document.data)}---\n\n${document.body}`;
    return this.writeKept(path, text, backup);
  }

  override copy(from: string, to: string): Result<string, AppError> {
    const source = this.locate(from);
    if (!source.ok) return source;
    const target = this.locate(to);
    if (!target.ok) return target;
    if (existsSync(target.value))
      return fail({ code: 'exists', message: `${to} já existe: a cópia não passa por cima.` });
    return attempt(to, () => {
      mkdirSync(dirname(target.value), { recursive: true });
      cpSync(source.value, target.value, {
        recursive: true,
        verbatimSymlinks: true,
        preserveTimestamps: true,
        errorOnExist: true,
        force: false,
      });
      return to;
    });
  }

  override remove(path: string): Result<string, AppError> {
    const absolute = this.locate(path);
    if (!absolute.ok) return absolute;
    return attempt(path, () => {
      rmSync(absolute.value, { recursive: true, force: true });
      return path;
    });
  }

  override prepare(folder: string): Result<string, AppError> {
    const absolute = this.locate(folder);
    if (!absolute.ok) return absolute;
    return attempt(folder, () => {
      mkdirSync(absolute.value, { recursive: true });
      return absolute.value;
    });
  }
}
