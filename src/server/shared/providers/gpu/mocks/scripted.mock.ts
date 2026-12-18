import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { GpuProvider, type Gpu } from '../gpu.provider';

/** Uma leitura do roteiro: as GPUs, `null` (sem GPU) ou o erro; `rejects`, a promessa que rejeita. */
export type Answer = Result<readonly Gpu[] | null, AppError> | 'rejects';

/**
 * GPUs de mentira com um roteiro: cada leitura devolve a resposta seguinte dada pela spec, em ordem
 * (acabado o roteiro, sem GPU). Anota o prazo de cada leitura, para as specs contarem quantas foram.
 */
export class ScriptedMock extends GpuProvider {
  readonly timeouts: number[] = [];

  constructor(private readonly answers: Answer[] = []) {
    super();
  }

  override read(timeout: number): Promise<Result<readonly Gpu[] | null, AppError>> {
    this.timeouts.push(timeout);
    const answer = this.answers.shift() ?? ok(null);
    return answer === 'rejects'
      ? Promise.reject(new Error('a leitura da GPU lançou'))
      : Promise.resolve(answer);
  }
}
