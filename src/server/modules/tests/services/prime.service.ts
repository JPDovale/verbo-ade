import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { SandboxRecord } from '../../../../shared/schemas/sandbox.schema';
import type { GitProvider } from '../../../shared/providers/git/git.provider';
import type { RecordsRepository } from '../../sandboxes/repositories/records.repository';
import type { RunService } from '../../sandboxes/services/run.service';

/**
 * Prepara a cópia de uma vaga: roda o `setup` da receita quando ele ou o código da foto mudou desde
 * a última vez nessa vaga (a impressão fica no registro dela). O código conta inteiro, não só os
 * lockfiles: o setup também gera código e compila pacotes (o client do Prisma, o `dist` de um pacote
 * do monorepo), e esses artefatos de uma foto anterior quebram as baterias da nova. A mesma foto de
 * novo (a mesma árvore) aproveita o que já está na cópia.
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
    const tree = await this.git.tree(slot.path);
    if (!tree.ok) return tree;
    const fingerprint = `${setup.join(' && ')} | ${tree.value}`;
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
