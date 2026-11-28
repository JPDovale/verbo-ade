import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import type { RunService } from '../../sandboxes/services/run.service';

/** Os lockfiles que, mudando, pedem o setup de novo (as dependências mudaram). */
const LOCKS = [
  'pnpm-lock.yaml',
  'package-lock.json',
  'yarn.lock',
  'bun.lock',
  'bun.lockb',
  'poetry.lock',
  'uv.lock',
  'Gemfile.lock',
  'go.sum',
  'Cargo.lock',
];

/**
 * Prepara a cópia de uma vaga: roda o `setup` da receita só quando ele ou um lockfile mudou desde a
 * última vez nessa vaga (a impressão fica no registro dela); senão, as dependências de antes servem.
 */
export class PrimeService {
  constructor(
    private readonly git: GitProvider,
    private readonly records: RecordsRepository,
    private readonly run: RunService,
  ) {}

  async execute(
    slot: SandboxRecord,
    setup: readonly string[],
    env: Readonly<Record<string, string>>,
  ): Promise<Result<SandboxRecord, AppError>> {
    const locks = this.git.fingerprint(slot.path, LOCKS);
    if (!locks.ok) return locks;
    const fingerprint = `${setup.join(' && ')} | ${locks.value}`;
    if (slot.fingerprint === fingerprint) return ok(slot);
    for (const script of setup) {
      const code = await this.run.execute(slot, script, env);
      if (!code.ok) return code;
      if (code.value !== 0)
        return fail({
          code: 'setup-failed',
          message: `O passo "${script}" do setup saiu com o código ${String(code.value)}.`,
        });
    }
    return this.records.put({ ...slot, prepared: true, fingerprint });
  }
}
