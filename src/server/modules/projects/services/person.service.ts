import type { AppError } from '../../../../shared/kernel/error';
import { ok, type Result } from '../../../../shared/kernel/result';
import { slugify } from '../../../../shared/kernel/slug';
import type { GitProvider } from '../../../shared/providers/git/git.provider';

/**
 * Quem é a pessoa num projeto: o `user.name` do git ali, em kebab-case (o nome do arquivo dela em
 * `.verbo/people/`). Sem nome (ou um nome sem letras nem dígitos), `null`.
 */
export class PersonService {
  constructor(private readonly git: GitProvider) {}

  async execute(project: string): Promise<Result<string | null, AppError>> {
    const author = await this.git.author(project);
    if (!author.ok) return author;
    const person = author.value === null ? '' : slugify(author.value);
    return ok(person === '' ? null : person);
  }
}
