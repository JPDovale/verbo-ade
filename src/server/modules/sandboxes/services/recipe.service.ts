import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecipesRepository } from '../repositories/recipes.repository';
import type { SuggestService } from './suggest.service';

/** A receita do projeto (o texto; `null` sem ela) e a sugestão mapeada do repositório. */
export interface RecipeText {
  readonly text: string | null;
  readonly suggested: string;
}

/** Como a aplicação do projeto sobe num sandbox: a receita escrita e a que o repositório sugere. */
export class RecipeService {
  constructor(
    private readonly recipes: RecipesRepository,
    private readonly suggest: SuggestService,
  ) {}

  execute(project: string): Result<RecipeText, AppError> {
    const text = this.recipes.text(project);
    return text.ok ? ok({ text: text.value, suggested: this.suggest.execute(project) }) : text;
  }
}
