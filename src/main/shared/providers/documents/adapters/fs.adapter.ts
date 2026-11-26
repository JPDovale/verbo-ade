import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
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

  private readText(path: string): Result<string, AppError> {
    const absolute = this.locate(path);
    if (!absolute.ok) return absolute;
    if (!existsSync(absolute.value)) return failure('not-found', `${path} não existe.`);
    return attempt(path, () => readFileSync(absolute.value, 'utf8'));
  }

  private writeText(path: string, text: string): Result<string, AppError> {
    const absolute = this.locate(path);
    if (!absolute.ok) return absolute;
    return attempt(path, () => {
      mkdirSync(dirname(absolute.value), { recursive: true });
      writeFileSync(absolute.value, text);
      return path;
    });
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
