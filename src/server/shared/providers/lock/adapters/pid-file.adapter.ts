import { randomUUID } from 'node:crypto';
import {
  existsSync,
  linkSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { uptime } from 'node:os';
import { dirname } from 'node:path';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { LockProvider } from '../lock.provider';

/** O que o arquivo do lock guarda: o PID do dono e quando a máquina subiu (em segundos). */
interface Owner {
  readonly pid: number;
  readonly boot: number;
}

/** A folga, em segundos, entre duas contas da hora do boot (o relógio anda entre uma e outra). */
const BOOT_SLACK = 120;

/** As peças do sistema que o adapter usa: o PID, a hora do boot e se um processo está vivo. */
export interface LockSystem {
  readonly pid: number;
  readonly boot: () => number;
  readonly alive: (pid: number) => boolean;
}

/** Se o processo existe: o sinal 0 não faz nada, só pergunta (EPERM: existe, de outro usuário). */
function alive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM';
  }
}

/** O sistema de verdade: este processo, a hora do boot pelo uptime e o sinal 0. */
const REAL_SYSTEM: LockSystem = {
  pid: process.pid,
  boot: () => Math.round(Date.now() / 1000 - uptime()),
  alive,
};

function codeOf(error: unknown): unknown {
  return error instanceof Error && 'code' in error ? error.code : undefined;
}

function reason(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** O dono gravado no arquivo, ou nenhum (sem arquivo, ou um arquivo que não diz um dono). */
function ownerIn(file: string): Owner | undefined {
  if (!existsSync(file)) return undefined;
  try {
    const data: unknown = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof data !== 'object' || data === null) return undefined;
    const { pid, boot } = data as Record<string, unknown>;
    return typeof pid === 'number' && typeof boot === 'number' ? { pid, boot } : undefined;
  } catch {
    return undefined;
  }
}

/**
 * O lock num arquivo com o PID do dono e a hora do boot, criado de uma vez (um temporário novo
 * ligado com o nome final: dois processos nunca o criam juntos). Um dono que morreu, ou de antes do
 * boot (o PID pode ser de outro processo agora), não vale: o arquivo dele é posto de lado e tomado.
 */
export class PidFileAdapter extends LockProvider {
  constructor(
    private readonly file: string,
    private readonly system: LockSystem = REAL_SYSTEM,
  ) {
    super();
  }

  /** O dono, se ele ainda vale: vivo e desta subida da máquina. */
  private live(owner: Owner | undefined): owner is Owner {
    return (
      owner !== undefined &&
      Math.abs(owner.boot - this.system.boot()) <= BOOT_SLACK &&
      (owner.pid === this.system.pid || this.system.alive(owner.pid))
    );
  }

  override acquire(): Result<number, AppError> {
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      for (let attempt = 0; attempt < 3; attempt += 1) {
        const created = this.create();
        if (!created.ok) return created;
        if (created.value) return ok(this.system.pid);
        const owner = ownerIn(this.file);
        if (owner?.pid === this.system.pid && this.live(owner)) return ok(this.system.pid);
        if (this.live(owner))
          return fail({
            code: 'locked',
            message: `Outro processo do Verbo (PID ${String(owner.pid)}) já está usando ${dirname(this.file)}.`,
          });
        const aside = this.setAside(owner);
        if (!aside.ok) return aside;
      }
      return fail({
        code: 'locked',
        message: `O lock ${this.file} mudou de dono no meio da tomada.`,
      });
    } catch (error) {
      return fail({ code: 'lock-failed', message: `${this.file}: ${reason(error)}` });
    }
  }

  /** Cria o arquivo já com este processo como dono; `false` quando ele já existe. */
  private create(): Result<boolean, AppError> {
    const temporary = `${this.file}.${randomUUID()}.tmp`;
    const owner: Owner = { pid: this.system.pid, boot: this.system.boot() };
    try {
      writeFileSync(temporary, `${JSON.stringify(owner)}\n`, {
        flag: 'wx',
        mode: 0o600,
        flush: true,
      });
      linkSync(temporary, this.file);
      return ok(true);
    } catch (error) {
      if (codeOf(error) === 'EEXIST') return ok(false);
      return fail({ code: 'lock-failed', message: `${this.file}: ${reason(error)}` });
    } finally {
      rmSync(temporary, { force: true });
    }
  }

  /**
   * Tira do caminho o arquivo de um dono que não vale. Ele é renomeado (não apagado): se outro
   * processo já o tinha trocado por um lock novo, o novo volta para o lugar.
   */
  private setAside(stale: Owner | undefined): Result<true, AppError> {
    const aside = `${this.file}.${randomUUID()}.stale`;
    try {
      renameSync(this.file, aside);
    } catch (error) {
      if (codeOf(error) === 'ENOENT') return ok(true);
      return fail({ code: 'lock-failed', message: `${this.file}: ${reason(error)}` });
    }
    const moved = ownerIn(aside);
    const same = moved?.pid === stale?.pid && moved?.boot === stale?.boot;
    const back: Result<true, AppError> = !same && this.live(moved) ? this.putBack(aside) : ok(true);
    rmSync(aside, { force: true });
    return back;
  }

  /** Devolve ao lugar o lock vivo que foi tirado por engano (se ninguém tomou o lugar no meio). */
  private putBack(aside: string): Result<true, AppError> {
    try {
      linkSync(aside, this.file);
      return ok(true);
    } catch (error) {
      if (codeOf(error) === 'EEXIST') return ok(true);
      return fail({ code: 'lock-failed', message: `${this.file}: ${reason(error)}` });
    }
  }

  override holder(): Result<number | null, AppError> {
    const owner = ownerIn(this.file);
    return ok(this.live(owner) ? owner.pid : null);
  }

  override release(): Result<boolean, AppError> {
    const owner = ownerIn(this.file);
    if (owner?.pid !== this.system.pid) return ok(false);
    try {
      rmSync(this.file, { force: true });
      return ok(true);
    } catch (error) {
      return fail({ code: 'lock-failed', message: `${this.file}: ${reason(error)}` });
    }
  }
}
