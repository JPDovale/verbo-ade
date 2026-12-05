import { readdirSync, readFileSync } from 'node:fs';
import type { AppError } from '../../../../../shared/kernel/error';
import type { ProcessRow } from '../../../../../shared/kernel/process-tree';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { ProcessTreeProvider } from '../process-tree.provider';

/** Os ms de CPU de um tique do kernel (o `CLK_TCK` do Linux, quase sempre 100 por segundo). */
const MS_PER_TICK = 10;

/** O texto de um arquivo do `/proc`, ou nada (o processo saiu no meio da leitura). */
function read(path: string): string | null {
  try {
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

/** O processo do `/proc/<pid>`: os campos do `stat` (depois do nome, que pode ter espaços) e o VmRSS. */
function processOf(pid: number): ProcessRow | null {
  const stat = read(`/proc/${String(pid)}/stat`);
  const status = read(`/proc/${String(pid)}/status`);
  if (stat === null || status === null) return null;
  const fields = stat.slice(stat.lastIndexOf(')') + 2).split(' ');
  const rss = /^VmRSS:\s+(\d+) kB$/m.exec(status);
  return {
    pid,
    parent: Number(fields[1]),
    group: Number(fields[2]),
    cpu: (Number(fields[11]) + Number(fields[12])) * MS_PER_TICK,
    memory: rss?.[1] === undefined ? 0 : Number(rss[1]) * 1024,
  };
}

/**
 * Os processos pelo `/proc` do Linux (a CPU de cada um em tiques do `stat`, a memória o VmRSS do
 * `status`); parar manda o sinal ao grupo inteiro do líder (o shell e tudo o que ele abriu).
 */
export class LinuxProcAdapter extends ProcessTreeProvider {
  override list(): Result<readonly ProcessRow[], AppError> {
    let entries: string[];
    try {
      entries = readdirSync('/proc');
    } catch {
      return ok([]);
    }
    return ok(
      entries
        .filter((entry) => /^\d+$/.test(entry))
        .flatMap((entry) => processOf(Number(entry)) ?? []),
    );
  }

  /** O boot (`boot_id`) e o tique em que o processo nasceu (o 22º campo do `stat`). */
  override identity(pid: number): Promise<Result<string | null, AppError>> {
    const stat = read(`/proc/${String(pid)}/stat`);
    const boot = read('/proc/sys/kernel/random/boot_id');
    if (stat === null || boot === null) return Promise.resolve(ok(null));
    const started = stat.slice(stat.lastIndexOf(')') + 2).split(' ')[19];
    return Promise.resolve(ok(started === undefined ? null : `${boot.trim()}/${started}`));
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
