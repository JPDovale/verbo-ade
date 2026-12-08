import type { AppError } from '../../../../../shared/kernel/error';
import { ok, type Result } from '../../../../../shared/kernel/result';
import { HomeProvider } from '../home.provider';

/** A casa de cada projeto pelo mapa dado; um projeto fora dele é a própria casa. */
export class FixedMock extends HomeProvider {
  constructor(private readonly homes: Readonly<Record<string, string>>) {
    super();
  }

  override home(project: string): Result<string, AppError> {
    return ok(this.homes[project] ?? project);
  }
}
