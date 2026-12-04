import type { AppError } from '../../../../shared/kernel/error';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import type { Recipe, SandboxRecord, Suite } from '../../../../shared/schemas/sandbox.schema';
import type { RecipesRepository } from '../../sandboxes/repositories/recipes.repository';
import type { PrepareService } from '../../sandboxes/services/prepare.service';
import type { StageService } from '../../sandboxes/services/stage.service';
import type { PrimeService } from './prime.service';

/** Uma vaga pronta: o registro dela, o ambiente dos comandos, as baterias e a receita delas. */
export interface Ready {
  readonly slot: SandboxRecord;
  readonly env: Readonly<Record<string, string>>;
  readonly suites: readonly Suite[];
  readonly recipe: Recipe;
}

/**
 * Deixa a cópia de uma vaga (já com a foto do código) pronta, com o mesmo isolamento dos
 * sandboxes: as portas reservadas para ela, os arquivos de fora do git (com as portas dela), os
 * composes isolados num projeto só dela e o setup (quando as dependências mudaram). O arquivo de
 * variáveis dos testes (`tests.envFile`), lido da pasta do projeto, entra no ambiente das baterias
 * por cima das outras; sem ele, a execução dá erro.
 */
export class ProvisionService {
  constructor(
    private readonly prepare: PrepareService,
    private readonly stage: StageService,
    private readonly prime: PrimeService,
    private readonly recipes: RecipesRepository,
  ) {}

  async execute(slot: SandboxRecord): Promise<Result<Ready, AppError>> {
    const prepared = await this.prepare.execute(slot.id);
    if (!prepared.ok) return prepared;
    const { record, plan } = prepared.value;
    if (plan === null || plan.recipe.tests === undefined)
      return fail({ code: 'no-tests', message: 'A receita do projeto não tem mais `tests`.' });
    const { envFile } = plan.recipe.tests;
    const extra = envFile === undefined ? ok({}) : this.recipes.variables(record.project, envFile);
    if (!extra.ok) return extra;
    const env = this.stage.execute(record, plan, extra.value);
    if (!env.ok) return env;
    const primed = await this.prime.execute(record, plan.recipe.setup, env.value);
    if (!primed.ok) return primed;
    return ok({
      slot: primed.value,
      env: env.value,
      suites: plan.recipe.tests.suites,
      recipe: plan.recipe,
    });
  }
}
