import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import type { RecipesRepository } from '../repositories/recipes.repository';

/** Grava a receita do projeto (o `.verbo/sandbox.yaml`), só se ela for válida. */
export class SaveService {
  constructor(private readonly recipes: RecipesRepository) {}

  execute(project: string, text: string): Result<string, AppError> {
    const saved = this.recipes.write(project, text);
    if (!saved.ok) return saved;
    const written = this.recipes.text(project);
    if (!written.ok) return written;
    return ok(written.value ?? text);
  }
}
