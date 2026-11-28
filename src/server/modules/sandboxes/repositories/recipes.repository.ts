import type { AppError } from '../../../../shared/kernel/error';
import { parseEnv } from '../../../../shared/kernel/dotenv';
import { describeIssues } from '../../../../shared/kernel/issues';
import { diskPathIn, verboFolderOf } from '../../../../shared/kernel/place';
import { fail, ok, type Result } from '../../../../shared/kernel/result';
import { recipeSchema, type Recipe } from '../../../../shared/schemas/sandbox.schema';
import type { DocumentsProvider } from '../../../shared/providers/documents/documents.provider';

/** Na `.verbo` de um projeto: como a aplicação sobe num sandbox. */
const FILE = 'sandbox.yaml';

/** O `.verbo/sandbox.yaml` de um projeto, pelo provider com raiz no disco: o texto e a receita. */
export class RecipesRepository {
  constructor(private readonly disk: DocumentsProvider) {}

  /** O texto da receita, como a pessoa escreveu; `null` sem ela. */
  text(project: string): Result<string | null, AppError> {
    const text = this.disk.readText(this.pathOf(project));
    if (!text.ok) return text.error.code === 'not-found' ? ok(null) : text;
    return ok(text.value);
  }

  /** A receita, validada; `null` sem ela. */
  read(project: string): Result<Recipe | null, AppError> {
    const data = this.disk.readData(this.pathOf(project));
    if (!data.ok) return data.error.code === 'not-found' ? ok(null) : data;
    if (data.value === null)
      return fail({ code: 'invalid-recipe', message: `.verbo/${FILE}: a receita está vazia.` });
    const recipe = recipeSchema.safeParse(data.value);
    if (!recipe.success)
      return fail({
        code: 'invalid-recipe',
        message: `.verbo/${FILE}: ${describeIssues(recipe.error)}`,
      });
    return ok(recipe.data);
  }

  /** Grava o texto se ele for uma receita válida; senão, o arquivo volta a ser o que era. */
  write(project: string, text: string): Result<Recipe, AppError> {
    const before = this.text(project);
    if (!before.ok) return before;
    const written = this.disk.writeText(
      this.pathOf(project),
      text.endsWith('\n') ? text : `${text}\n`,
    );
    if (!written.ok) return written;
    const recipe = this.read(project);
    if (recipe.ok && recipe.value !== null) return ok(recipe.value);
    const restored =
      before.value === null
        ? this.disk.remove(this.pathOf(project))
        : this.disk.writeText(this.pathOf(project), before.value);
    if (!restored.ok) return restored;
    return recipe.ok ? fail({ code: 'not-found', message: `.verbo/${FILE} sumiu.` }) : recipe;
  }

  /**
   * As variáveis de um arquivo no formato de um `.env`, na pasta do projeto (o caminho relativo à
   * raiz dele, como a receita o diz), ainda sem as portas no lugar.
   */
  variables(project: string, file: string): Result<Record<string, string>, AppError> {
    const text = this.disk.readText(diskPathIn(project, file));
    if (text.ok) return ok(parseEnv(text.value));
    return fail({
      code: text.error.code,
      message:
        text.error.code === 'not-found'
          ? `${file}: o arquivo de variáveis dos testes não existe na pasta do projeto.`
          : `${file}: ${text.error.message}`,
    });
  }

  private pathOf(project: string): string {
    return `${verboFolderOf(project)}/${FILE}`;
  }
}
