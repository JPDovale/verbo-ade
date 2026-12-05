import { execFile } from 'node:child_process';
import type { AppError } from '../../../../../shared/kernel/error';
import type { ProcessRow } from '../../../../../shared/kernel/process-tree';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { ProcessTreeProvider } from '../process-tree.provider';

/** As colunas do `ps`, sem cabeçalho: o processo, o pai, o grupo, a CPU gasta e a memória (em KB). */
const COLUMNS = ['-A', '-o', 'pid=,ppid=,pgid=,time=,rss='];

/** Roda o programa e devolve a saída (lança quando ele falha); a montagem dá um com prazo. */
export type Run = (file: string, args: readonly string[]) => string;

/** Roda o programa sem segurar o servidor e devolve a saída (rejeita quando ele falha). */
export type Query = (file: string, args: readonly string[]) => Promise<string>;

/** Quanto o `ps` da identidade pode levar. */
const QUERY_TIMEOUT_MS = 5000;

function queried(file: string, args: readonly string[]): Promise<string> {
  return new Promise((done, failed) => {
    execFile(file, [...args], { encoding: 'utf8', timeout: QUERY_TIMEOUT_MS }, (error, stdout) => {
      if (error) failed(error);
      else done(stdout);
    });
  });
}

/** A CPU do `ps` (`[dias-][horas:]minutos:segundos[.centésimos]`) em ms. */
function msOf(time: string): number {
  const [days, clock] = time.includes('-') ? time.split('-', 2) : ['0', time];
  const seconds = (clock ?? '').split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  return Math.round((Number(days) * 86_400 + seconds) * 1000);
}

/** Uma linha do `ps`: cinco colunas separadas por espaços (uma linha torta fica de fora). */
function rowOf(line: string): ProcessRow[] {
  const [pid, parent, group, time, rss] = line.trim().split(/\s+/);
  if (pid === undefined || time === undefined || rss === undefined) return [];
  const row = {
    pid: Number(pid),
    parent: Number(parent),
    group: Number(group),
    cpu: msOf(time),
    memory: Number(rss) * 1024,
  };
  return Object.values(row).every(Number.isFinite) ? [row] : [];
}

/**
 * Os processos pelo `ps` do macOS (que não tem `/proc`): a CPU de cada um é a do `time` (usuário e
 * sistema), a memória o RSS. Parar manda o sinal ao grupo inteiro do líder, como no Linux.
 */
export class MacosPsAdapter extends ProcessTreeProvider {
  constructor(
    private readonly run: Run,
    private readonly query: Query = queried,
  ) {
    super();
  }

  /** A hora em que o processo nasceu (`lstart` do `ps`); um `ps` vazio é um processo que saiu. */
  override async identity(pid: number): Promise<Result<string | null, AppError>> {
    try {
      const started = (await this.query('ps', ['-o', 'lstart=', '-p', String(pid)])).trim();
      return ok(started === '' ? null : started);
    } catch {
      // O `ps` sai com erro quando o processo não existe.
      return ok(null);
    }
  }

  override list(): Result<readonly ProcessRow[], AppError> {
    try {
      return ok(this.run('ps', COLUMNS).split('\n').flatMap(rowOf));
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return fail({ code: 'command-failed', message: `O ps não respondeu: ${message}` });
    }
  }

  override stop(leader: number, force: boolean): Result<boolean, AppError> {
    try {
      process.kill(-leader, force ? 'SIGKILL' : 'SIGTERM');
      return ok(true);
    } catch {
      // O grupo já tinha saído.
      return ok(false);
    }
  }
}
