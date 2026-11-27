import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { StoreProvider } from '../store.provider';

const NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*\.json$/;

/** Cada arquivo em `<pasta>/<nome>.json`, gravado inteiro (num temporário renomeado). */
export class JsonFileAdapter extends StoreProvider {
  constructor(private readonly folder: string) {
    super();
  }

  private fileOf(name: string): Result<string, AppError> {
    return NAME.test(name)
      ? ok(join(this.folder, name))
      : fail({ code: 'invalid-name', message: `"${name}" não é um arquivo da interface.` });
  }

  override read(name: string): Result<unknown, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    if (!existsSync(file.value)) return fail({ code: 'not-found', message: `Não há ${name}.` });
    try {
      return ok(JSON.parse(readFileSync(file.value, 'utf8')));
    } catch (error) {
      return fail({ code: 'invalid-json', message: `${name}: ${String(error)}` });
    }
  }

  override write(name: string, data: unknown): Result<string, AppError> {
    const file = this.fileOf(name);
    if (!file.ok) return file;
    mkdirSync(this.folder, { recursive: true });
    const temporary = `${file.value}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(data, null, 2)}\n`, { mode: 0o600 });
    renameSync(temporary, file.value);
    return ok(name);
  }
}
