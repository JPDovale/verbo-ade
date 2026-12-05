import { randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, renameSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { thrown, type LogEntry } from '../../../../../shared/kernel/log';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { LogProvider } from '../log.provider';

/** O tamanho de cada arquivo e quantos antigos ficam, além do atual. */
export interface Rotation {
  /** Passou disso (em bytes), o arquivo atual vira o `.1` e um novo começa. */
  readonly maxBytes: number;
  /** Quantos arquivos antigos ficam (`server.1.log` … `server.<keep>.log`); o mais velho sai. */
  readonly keep: number;
}

/** Onde a linha também aparece (a saída do processo, que o serviço do sistema guarda); nada, sem isto. */
export type Mirror = (line: string) => void;

/**
 * O registro num arquivo da pasta privada (`server.log`), uma linha JSON por entrada (a hora, o id,
 * o peso, a origem, a frase e o erro com a pilha), girando por tamanho: o atual vira `server.1.log`,
 * e assim por diante, até `keep`. A escrita é síncrona, para a linha estar no disco mesmo se o
 * processo cair logo depois. Cada linha também vai ao `mirror` em texto curto.
 */
export class RotatingFileAdapter extends LogProvider {
  private readonly file: string;

  constructor(
    private readonly folder: string,
    private readonly rotation: Rotation,
    private readonly mirror?: Mirror,
  ) {
    super();
    this.file = join(folder, 'server.log');
  }

  override write(entry: LogEntry): Result<string, AppError> {
    const id = randomBytes(4).toString('hex');
    const at = new Date().toISOString();
    const error = entry.error === undefined ? {} : { error: thrown(entry.error) };
    const line = `${JSON.stringify({ at, id, level: entry.level, scope: entry.scope, message: entry.message, ...error })}\n`;
    this.mirror?.(
      `[${entry.scope}] ${entry.message}${entry.error === undefined ? '' : ` (${id})`}`,
    );
    try {
      mkdirSync(this.folder, { recursive: true, mode: 0o700 });
      this.rotate(Buffer.byteLength(line));
      appendFileSync(this.file, line, { mode: 0o600 });
      return ok(id);
    } catch (problem) {
      return fail({ code: 'log-failed', message: `O registro não gravou: ${thrown(problem)}` });
    }
  }

  /** Abre espaço para a linha: o atual vira o `.1`, o `.1` vira o `.2`… e o mais velho sai. */
  private rotate(incoming: number): void {
    if (!existsSync(this.file) || statSync(this.file).size + incoming <= this.rotation.maxBytes)
      return;
    const old = (index: number): string => join(this.folder, `server.${String(index)}.log`);
    rmSync(old(this.rotation.keep), { force: true });
    for (let index = this.rotation.keep - 1; index >= 1; index -= 1)
      if (existsSync(old(index))) renameSync(old(index), old(index + 1));
    if (this.rotation.keep > 0) renameSync(this.file, old(1));
    else rmSync(this.file, { force: true });
  }
}
