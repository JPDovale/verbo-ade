import { execFileSync } from 'node:child_process';
import type { AppError } from '../../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../../shared/kernel/result';
import { GitProvider } from '../git.provider';

/** O que o git escreveu, sem a quebra de linha do fim; o erro quando ele sai com falha. */
function git(folder: string, args: readonly string[]): Result<string, AppError> {
  try {
    const out = execFileSync('git', ['-C', folder, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return ok(out.trim());
  } catch (error) {
    const status = (error as { status?: unknown }).status;
    const message = error instanceof Error ? error.message : String(error);
    return fail({ code: typeof status === 'number' ? 'git-failed' : 'git-missing', message });
  }
}

/** O git da máquina, chamado pelo `execFileSync` (sem shell). */
export class ExecFileAdapter extends GitProvider {
  override root(folder: string): Result<string, AppError> {
    const top = git(folder, ['rev-parse', '--show-toplevel']);
    if (top.ok && top.value !== '') return top;
    if (!top.ok && top.error.code === 'git-missing')
      return fail({
        code: 'git-missing',
        message: `O git não está instalado: ${top.error.message}`,
      });
    return fail({
      code: 'not-a-repository',
      message: `${folder} não está num repositório git.`,
    });
  }

  override author(folder: string): Result<string | null, AppError> {
    const name = git(folder, ['config', 'user.name']);
    if (name.ok) return ok(name.value === '' ? null : name.value);
    return name.error.code === 'git-failed' ? ok(null) : name;
  }
}
