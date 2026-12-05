import { execFile, execFileSync } from 'node:child_process';
import type { AppError } from '../../../../../shared/kernel/error';
import type { ProcessRow } from '../../../../../shared/kernel/process-tree';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { ProcessTreeProvider } from '../process-tree.provider';

/** A consulta do CIM: uma linha por processo, com o pai, a CPU (em 100 ns) e a memória (em bytes). */
const QUERY =
  'Get-CimInstance Win32_Process | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId) $($_.KernelModeTime) $($_.UserModeTime) $($_.WorkingSetSize)" }';

/** As ferramentas do Windows que o adapter usa. */
export interface WindowsTools {
  /** O PowerShell que consulta o CIM (a montagem diz qual). */
  readonly powershell: string;
  /** Roda o programa e devolve a saída, sem segurar o servidor. */
  readonly query?: (file: string, args: readonly string[]) => Promise<string>;
  /** Roda o programa até o fim (lança quando ele falha). */
  readonly run?: (file: string, args: readonly string[]) => void;
}

/** Uma linha da consulta: o processo, o pai, as duas CPUs e a memória (uma linha torta fica de fora). */
function rowOf(line: string): ProcessRow[] {
  const [pid, parent, kernel, user, memory] = line.trim().split(/\s+/).map(Number);
  if (pid === undefined || kernel === undefined || user === undefined) return [];
  const row = {
    pid,
    parent: parent ?? Number.NaN,
    group: pid,
    cpu: Math.round((kernel + user) / 10_000),
    memory: memory ?? Number.NaN,
  };
  return Object.values(row).every(Number.isFinite) ? [row] : [];
}

function queried(file: string, args: readonly string[]): Promise<string> {
  return new Promise((done, failed) => {
    execFile(file, [...args], { encoding: 'utf8', windowsHide: true }, (error, stdout) => {
      if (error) failed(error);
      else done(stdout);
    });
  });
}

/**
 * Os processos pelo CIM do Windows (`Win32_Process`), que não tem grupos de processos: cada um é o
 * próprio grupo, e o que o líder abriu se acha pelo pai. Abrir o PowerShell leva quase um segundo,
 * então a tabela vem da consulta anterior e a próxima já começa, sem segurar o servidor (a primeira
 * leitura sai vazia). Parar é o `taskkill` da árvore do líder.
 */
export class WindowsCimAdapter extends ProcessTreeProvider {
  private rows: readonly ProcessRow[] = [];

  private pending = false;

  private readonly query: (file: string, args: readonly string[]) => Promise<string>;

  private readonly run: (file: string, args: readonly string[]) => void;

  constructor(private readonly tools: WindowsTools) {
    super();
    this.query = tools.query ?? queried;
    this.run = tools.run ?? ((file, args) => void execFileSync(file, args, { windowsHide: true }));
  }

  /** Começa uma consulta, se nenhuma está a caminho: ela troca a tabela quando volta. */
  private refresh(): void {
    if (this.pending) return;
    this.pending = true;
    const args = ['-NoProfile', '-NonInteractive', '-Command', QUERY];
    void this.query(this.tools.powershell, args)
      .then((output) => {
        this.rows = output.split('\n').flatMap(rowOf);
      })
      .catch(() => {
        this.rows = [];
      })
      .finally(() => {
        this.pending = false;
      });
  }

  override list(): Result<readonly ProcessRow[], AppError> {
    const rows = this.rows;
    this.refresh();
    return ok(rows);
  }

  override stop(leader: number, force: boolean): Result<boolean, AppError> {
    try {
      this.run('taskkill', ['/pid', String(leader), '/T', ...(force ? ['/F'] : [])]);
      return ok(true);
    } catch {
      // A árvore já tinha saído.
      return ok(false);
    }
  }
}
