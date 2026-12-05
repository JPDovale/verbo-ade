import { randomUUID } from 'node:crypto';
import {
  appendFileSync,
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, extname, isAbsolute, relative, resolve } from 'node:path';
import { parse, stringify } from 'yaml';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { DocumentsProvider, type Entry, type MarkdownDocument } from '../documents.provider';

const FRONTMATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

function failure(code: string, message: string): Result<never, AppError> {
  return fail({ code, message });
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Uma operação no disco: o erro do sistema (permissão, pasta no lugar de arquivo…) vira `io-failed`. */
function attempt<T>(path: string, work: () => T): Result<T, AppError> {
  try {
    return ok(work());
  } catch (error) {
    return failure('io-failed', `${path}: ${reason(error)}`);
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
    return this.put(path, (absolute) => writeFileSync(absolute, text));
  }

  override publish(path: string, text: string, exclusive = false): Result<string, AppError> {
    return this.put(path, (absolute) => {
      const temporary = `${absolute}.${randomUUID()}.tmp`;
      try {
        writeFileSync(temporary, text, { flag: 'wx', mode: 0o600, flush: true });
        if (!exclusive) renameSync(temporary, absolute);
        else this.link(temporary, absolute, text);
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

  override readBytes(path: string): Result<string, AppError> {
    const absolute = this.existing(path);
    if (!absolute.ok) return absolute;
    return attempt(path, () => readFileSync(absolute.value).toString('base64'));
  }

  override writeBytes(path: string, data: string): Result<string, AppError> {
    return this.put(path, (absolute) => writeFileSync(absolute, Buffer.from(data, 'base64')));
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

  override writeData(path: string, data: unknown): Result<string, AppError> {
    const text = extname(path) === '.json' ? `${JSON.stringify(data, null, 2)}\n` : stringify(data);
    return this.writeText(path, text);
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

  override writeMarkdown(path: string, document: MarkdownDocument): Result<string, AppError> {
    return this.writeText(path, `---\n${stringify(document.data)}---\n\n${document.body}`);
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
