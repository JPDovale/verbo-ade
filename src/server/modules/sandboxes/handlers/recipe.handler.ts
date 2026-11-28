import { sandboxesContract } from '../../../../shared/contracts/sandboxes.contract';
import type { InputOf, OutputOf } from '../../../../shared/kernel/contract';
import type { AppError } from '../../../../shared/kernel/error';
import type { Handler } from '../../../../shared/kernel/handler';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecipeService } from '../services/recipe.service';

type Operation = typeof sandboxesContract.recipe;

/** `sandboxes:recipe`: a receita do projeto e a sugestão mapeada do repositório. */
export class RecipeHandler implements Handler {
  readonly contract = sandboxesContract.recipe;

  constructor(private readonly service: RecipeService) {}

  handle(input: InputOf<Operation>): Promise<Result<OutputOf<Operation>, AppError>> {
    const recipe = this.service.execute(input.project);
    return Promise.resolve(
      recipe.ok ? ok({ text: recipe.value.text, suggested: recipe.value.suggested }) : recipe,
    );
  }
}
